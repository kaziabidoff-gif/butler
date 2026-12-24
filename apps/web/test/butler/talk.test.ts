import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTalk, MAX_SECONDS, type TalkDeps } from "../../src/butler/talk/talk";
import { encodeWav, downsample } from "../../src/butler/talk/wav";

const RATE = 16_000;
const loud = () => new Float32Array(2048).fill(0.3);
const quiet = () => new Float32Array(2048).fill(0.001);

function setup(over: Partial<TalkDeps> = {}) {
  let feed: (samples: Float32Array, rate: number) => void = () => {};
  let spoken: { text: string; word: () => void; end: () => void } | undefined;
  let visibility = () => {};
  const mic = { stop: vi.fn() };
  const doc = { hidden: false, addEventListener: (_: string, fn: () => void) => { visibility = fn; }, removeEventListener: vi.fn() };
  const deps = {
    openMic: vi.fn(async (onSamples: typeof feed) => {
      feed = onSamples;
      return mic;
    }),
    send: vi.fn(async (_audio: Uint8Array, _signal: AbortSignal) => ({ heard: "what is overdue", answer: "Mr. Fool. Nothing is overdue." })),
    speaker: {
      prime: vi.fn(),
      speak: vi.fn((text: string, word: () => void, end: () => void) => { spoken = { text, word, end }; }),
      cancel: vi.fn(),
    },
    online: () => true,
    document: doc,
    beat: vi.fn(),
    ...over,
  };
  const talk = createTalk(deps as unknown as TalkDeps);
  return {
    talk,
    deps,
    mic,
    doc,
    hear: (samples: Float32Array) => feed(samples, RATE),
    spoken: () => spoken,
    hide: () => { doc.hidden = true; visibility(); },
    phase: () => talk.state().phase,
  };
}
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("talking to the star", () => {
  it("listens, finds the answer, speaks it and goes still", async () => {
    const s = setup();
    s.talk.start();
    expect(s.deps.speaker.prime).toHaveBeenCalled();
    expect(s.deps.openMic).toHaveBeenCalled();
    await flush();
    expect(s.phase()).toBe("listening");
    s.hear(loud());
    s.talk.done();
    expect(s.mic.stop).toHaveBeenCalled();
    expect(s.phase()).toBe("thinking");
    await flush();
    expect(s.talk.state()).toMatchObject({ phase: "speaking", heard: "what is overdue", answer: "Mr. Fool. Nothing is overdue." });
    expect(s.spoken()!.text).toBe("Mr. Fool. Nothing is overdue.");
    s.spoken()!.word();
    expect(s.deps.beat).toHaveBeenCalledWith("text", undefined);
    s.spoken()!.end();
    expect(s.phase()).toBe("answered");
  });

  it("sends a 16 kHz mono WAV", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    s.hear(loud());
    s.talk.done();
    const audio = s.deps.send.mock.calls[0]![0];
    expect(new TextDecoder().decode(audio.slice(0, 4))).toBe("RIFF");
    expect(audio.length).toBe(44 + 2048 * 2);
    expect(new DataView(audio.buffer).getUint32(24, true)).toBe(16_000);
  });

  it("sends out a ring for each sound, following the real level", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    for (const chunk of [quiet(), loud(), loud(), quiet(), loud()]) {
      s.hear(chunk);
      vi.advanceTimersByTime(200);
    }
    const rings = s.deps.beat.mock.calls.filter(([b]) => b === "sound");
    expect(rings).toHaveLength(2);
    expect(rings[0]![1]).toBeGreaterThan(0.5);
  });

  it("stops by itself after thirty seconds", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    s.hear(loud());
    expect(MAX_SECONDS).toBe(30);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.mic.stop).toHaveBeenCalled();
    expect(s.deps.send).toHaveBeenCalledTimes(1);
  });

  it("does not send silence", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    s.hear(quiet());
    s.talk.done();
    expect(s.talk.state()).toMatchObject({ phase: "error", error: expect.stringContaining("didn't hear anything") });
    expect(s.deps.send).not.toHaveBeenCalled();
    expect(s.deps.beat).toHaveBeenCalledWith("failed", undefined);
  });

  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "No microphone"],
    ["NotSupportedError", "can't record"],
    ["AbortError", "couldn't start"],
  ])("explains %s plainly", async (name, words) => {
    const s = setup({ openMic: vi.fn(async () => { throw Object.assign(new Error("x"), { name }); }) });
    s.talk.start();
    await flush();
    expect(s.talk.state()).toMatchObject({ phase: "error", error: expect.stringContaining(words) });
  });

  it("says there is no internet, before recording or while sending", async () => {
    const off = setup({ online: () => false });
    off.talk.start();
    expect(off.talk.state().error).toContain("No internet");
    expect(off.deps.openMic).not.toHaveBeenCalled();

    const dropped = setup({ send: vi.fn(async () => { throw new TypeError("Failed to fetch"); }) });
    dropped.talk.start();
    await flush();
    dropped.hear(loud());
    dropped.talk.done();
    await flush();
    expect(dropped.talk.state().error).toContain("No internet");
  });

  it("shows what the server says went wrong", async () => {
    const s = setup({ send: vi.fn(async () => { throw new Error("You've reached today's daily AI limit."); }) });
    s.talk.start();
    await flush();
    s.hear(loud());
    s.talk.done();
    await flush();
    expect(s.talk.state().error).toBe("You've reached today's daily AI limit.");
  });

  it("says so when no words were recognised", async () => {
    const s = setup({ send: vi.fn(async () => ({ heard: "", answer: "" })) });
    s.talk.start();
    await flush();
    s.hear(loud());
    s.talk.done();
    await flush();
    expect(s.talk.state().error).toContain("didn't catch");
  });
});

describe("stopping", () => {
  it("cancel stops the microphone, the request and the voice", async () => {
    const s = setup({ send: vi.fn(() => new Promise<never>(() => {})) });
    s.talk.start();
    await flush();
    s.hear(loud());
    s.talk.done();
    s.talk.cancel();
    expect(s.mic.stop).toHaveBeenCalled();
    expect((s.deps.send as ReturnType<typeof vi.fn>).mock.calls[0]![1].aborted).toBe(true);
    expect(s.deps.speaker.cancel).toHaveBeenCalled();
    expect(s.doc.removeEventListener).toHaveBeenCalled();
  });

  it("closes a microphone that opens after cancel", async () => {
    const s = setup();
    s.talk.start();
    s.talk.cancel();
    await flush();
    expect(s.mic.stop).toHaveBeenCalled();
  });

  it("stops the microphone when the app is hidden", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    s.hide();
    expect(s.mic.stop).toHaveBeenCalled();
    expect(s.talk.state().error).toContain("hidden");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.deps.send).not.toHaveBeenCalled();
  });

  it("stops speaking when the app is hidden", async () => {
    const s = setup();
    s.talk.start();
    await flush();
    s.hear(loud());
    s.talk.done();
    await flush();
    s.hide();
    expect(s.deps.speaker.cancel).toHaveBeenCalled();
    expect(s.phase()).toBe("answered");
  });
});

describe("sound", () => {
  it("brings the microphone's rate down to 16 kHz", () => {
    expect(downsample(new Float32Array(48_000).fill(0.5), 48_000)).toHaveLength(16_000);
    expect(downsample(new Float32Array(44_100), 44_100)).toHaveLength(16_000);
  });

  it("keeps thirty seconds under the server's limit", () => {
    expect(encodeWav(new Float32Array(30 * 16_000), 16_000).length).toBeLessThan(1_100_000);
  });
});

describe("headers", () => {
  it("allow the microphone for this app and keep everything else blocked", () => {
    const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
    expect(headers).toContain("Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=()\n");
    for (const kept of ["default-src 'self'; script-src 'self'", "frame-ancestors 'none'", "X-Frame-Options: DENY", "X-Content-Type-Options: nosniff", "Referrer-Policy: same-origin", "Cross-Origin-Opener-Policy: same-origin", "Strict-Transport-Security: max-age=31536000"]) {
      expect(headers).toContain(kept);
    }
  });
});
