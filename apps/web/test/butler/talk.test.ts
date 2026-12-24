import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTalk, type Line, type TalkDeps } from "../../src/butler/talk/talk";
import { encodeWav, downsample } from "../../src/butler/talk/wav";

const RATE = 16_000;
const block = (level: number) => new Float32Array(683).fill(level);
const MS = 683 / 16;

interface Turn {
  audio: Uint8Array;
  id: string;
  signal: AbortSignal;
  line(line: Line): void;
  finish(): void;
  fail(error: Error): void;
}

function setup(over: Partial<TalkDeps> = {}) {
  let feed: (samples: Float32Array, rate: number) => void = () => {};
  let lost = () => {};
  let visibility = () => {};
  const turns: Turn[] = [];
  const replies: { said: string[]; closed: boolean; start(): void; word(): void; done(): void }[] = [];
  const mic = { stop: vi.fn(), mute: vi.fn() };
  const doc = { hidden: false, addEventListener: (_: string, fn: () => void) => { visibility = fn; }, removeEventListener: vi.fn() };
  const deps = {
    openMic: vi.fn(async (onSamples: typeof feed, onLost: () => void) => {
      feed = onSamples;
      lost = onLost;
      return mic;
    }),
    send: vi.fn(
      (audio: Uint8Array, id: string, signal: AbortSignal, line: (l: Line) => void) =>
        new Promise<void>((finish, fail) => void turns.push({ audio, id, signal, line, finish, fail })),
    ),
    speaker: {
      prime: vi.fn(),
      open: vi.fn((on: { start(): void; word(): void; done(): void }) => {
        const reply = { said: [] as string[], closed: false, ...on };
        replies.push(reply);
        return { add: (text: string) => void reply.said.push(text), close: () => { reply.closed = true; } };
      }),
      cancel: vi.fn(),
    },
    online: () => true,
    document: doc,
    beat: vi.fn(),
    undo: vi.fn(async () => {}),
    now: () => Date.now(),
    id: vi.fn(() => "11111111-1111-4111-8111-111111111111"),
    ...over,
  };
  const talk = createTalk(deps as unknown as TalkDeps);
  /** The microphone delivers blocks for as long as it is open, muted or not. */
  const sound = async (ms: number, level: number | ((i: number) => number) = 0.002) => {
    for (let i = 0; i < Math.round(ms / MS); i++) {
      feed(block(typeof level === "number" ? level : level(i)), RATE);
      await vi.advanceTimersByTimeAsync(MS);
    }
  };
  const s = {
    talk,
    deps,
    mic,
    doc,
    turns,
    replies,
    sound,
    speak: (ms = 1000) => sound(ms, (i) => (i % 5 === 4 ? 0.002 : 0.2)),
    /** One spoken turn: words, then the quiet that ends them. */
    say: async (ms = 1000) => {
      await s.speak(ms);
      await sound(1200);
    },
    /** The server's reply to the latest turn. */
    reply: async (heard: string, ...says: string[]) => {
      const turn = turns.at(-1)!;
      turn.line({ type: "heard", heard });
      for (const text of says) turn.line({ type: "say", text });
      turn.line({ type: "done" });
      turn.finish();
      await vi.advanceTimersByTimeAsync(0);
    },
    start: async () => {
      talk.start();
      await vi.advanceTimersByTimeAsync(0);
    },
    finishSpeaking: async () => {
      replies.at(-1)!.done();
      await vi.advanceTimersByTimeAsync(0);
    },
    lose: () => lost(),
    hide: () => { doc.hidden = true; visibility(); },
    phase: () => talk.state().phase,
  };
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a conversation", () => {
  it("goes round from one tap: listen, think, speak, listen again", async () => {
    const s = setup();
    await s.start();
    expect(s.deps.speaker.prime).toHaveBeenCalled();
    expect(s.phase()).toBe("listening");
    await s.say();
    expect(s.phase()).toBe("thinking");
    await s.reply("what is overdue", "Mr. Fool. Nothing is overdue.");
    expect(s.talk.state()).toMatchObject({ phase: "speaking", heard: "what is overdue", answer: "Mr. Fool. Nothing is overdue." });
    expect(s.replies[0]!.said).toEqual(["Mr. Fool. Nothing is overdue."]);
    await s.finishSpeaking();
    expect(s.phase()).toBe("listening");
    await s.say();
    await s.reply("and tomorrow", "Mr. Fool. Nothing is due tomorrow.");
    expect(s.phase()).toBe("speaking");
    expect(s.deps.openMic).toHaveBeenCalledTimes(1);
    expect(s.mic.stop).not.toHaveBeenCalled();
    expect(s.turns[1]!.id).toBe(s.turns[0]!.id);
  });

  it("starts speaking the first sentence before the rest has arrived", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.line({ type: "heard", heard: "what first" });
    s.turns[0]!.line({ type: "say", text: "Mr. Fool. The report." });
    expect(s.phase()).toBe("speaking");
    expect(s.replies[0]!.closed).toBe(false);
    s.turns[0]!.line({ type: "say", text: "Then the bank." });
    s.turns[0]!.line({ type: "done" });
    expect(s.replies[0]!.said).toEqual(["Mr. Fool. The report.", "Then the bank."]);
    expect(s.replies[0]!.closed).toBe(true);
    expect(s.talk.state().answer).toBe("Mr. Fool. The report. Then the bank.");
  });

  it("uploads only the speech, as 16 kHz mono WAV", async () => {
    const s = setup();
    await s.start();
    await s.sound(5000);
    await s.say(1000);
    const { audio } = s.turns[0]!;
    expect(new TextDecoder().decode(audio.slice(0, 4))).toBe("RIFF");
    expect(new DataView(audio.buffer).getUint32(24, true)).toBe(16_000);
    expect((audio.length - 44) / 2 / RATE).toBeLessThan(1.7);
  });

  it("times each step from the end of the speech", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await vi.advanceTimersByTimeAsync(500);
    s.turns[0]!.line({ type: "heard", heard: "hello" });
    await vi.advanceTimersByTimeAsync(200);
    s.turns[0]!.line({ type: "say", text: "Mr. Fool. Hello." });
    await vi.advanceTimersByTimeAsync(100);
    s.replies[0]!.start();
    const t = s.talk.state().timing!;
    expect(t.pause).toBeGreaterThanOrEqual(900);
    expect(t.transcribe).toBeGreaterThanOrEqual(500);
    expect(t.answer).toBe(200);
    expect(t.voice).toBe(100);
    expect(t.total).toBe(t.pause + t.transcribe + t.answer + t.voice);
  });

  it("keeps listening when the server heard no words", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply("");
    expect(s.phase()).toBe("listening");
    expect(s.deps.speaker.open).not.toHaveBeenCalled();
  });

  it("sends a ring out for each sound, following the real level", async () => {
    const s = setup();
    await s.start();
    for (const level of [0.001, 0.3, 0.3, 0.001, 0.3]) await s.sound(200, level);
    const rings = s.deps.beat.mock.calls.filter(([b]) => b === "sound");
    expect(rings).toHaveLength(2);
    expect(rings[0]![1]).toBeGreaterThan(0.5);
  });

  it("lets Done end a turn in a noisy place", async () => {
    const s = setup();
    await s.start();
    await s.sound(2000, 0.07);
    expect(s.turns).toHaveLength(0);
    s.talk.tap();
    expect(s.phase()).toBe("thinking");
    expect(s.turns).toHaveLength(1);
  });

  it("does nothing for Done before anything was said", async () => {
    const s = setup();
    await s.start();
    await s.sound(1000);
    s.talk.done();
    expect(s.phase()).toBe("listening");
    expect(s.turns).toHaveLength(0);
  });

  it("does not send a knock", async () => {
    const s = setup();
    await s.start();
    await s.sound(500);
    await s.sound(120, 0.3);
    await s.sound(1500);
    expect(s.turns).toHaveLength(0);
    expect(s.phase()).toBe("listening");
  });
});

describe("never hearing itself", () => {
  it("mutes the microphone while it thinks and speaks, and ignores what arrives", async () => {
    const s = setup();
    await s.start();
    expect(s.mic.mute).toHaveBeenLastCalledWith(false);
    await s.say();
    expect(s.mic.mute).toHaveBeenLastCalledWith(true);
    await s.reply("what is overdue", "Mr. Fool. Nothing is overdue.");
    await s.say(3000);
    expect(s.turns).toHaveLength(1);
    expect(s.phase()).toBe("speaking");
    expect(s.mic.mute).toHaveBeenLastCalledWith(true);
    await s.finishSpeaking();
    expect(s.mic.mute).toHaveBeenLastCalledWith(false);
  });

  it("leaves out the echo just after it stops speaking", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply("hello", "Mr. Fool. Hello.");
    await s.finishSpeaking();
    await s.sound(250, 0.2);
    await s.sound(1500);
    expect(s.turns).toHaveLength(1);
  });
});

describe("interrupting", () => {
  it("stops the voice and listens at once when the star is tapped", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.line({ type: "heard", heard: "hello" });
    s.turns[0]!.line({ type: "say", text: "Mr. Fool. A long answer." });
    s.talk.tap();
    expect(s.deps.speaker.cancel).toHaveBeenCalled();
    expect(s.turns[0]!.signal.aborted).toBe(true);
    expect(s.phase()).toBe("listening");
    expect(s.mic.mute).toHaveBeenLastCalledWith(false);
    // What still arrives from the old turn is not spoken, and its end changes nothing.
    s.turns[0]!.line({ type: "say", text: "Too late." });
    s.turns[0]!.fail(new Error("aborted"));
    await s.finishSpeaking();
    expect(s.replies[0]!.said).toEqual(["Mr. Fool. A long answer."]);
    expect(s.phase()).toBe("listening");
    await s.say();
    expect(s.turns).toHaveLength(2);
  });
});

/** Every ending closes the microphone and stays closed. */
async function expectClosed(s: ReturnType<typeof setup>, phase: string, message: string) {
  expect(s.talk.state()).toMatchObject({ phase, message: expect.stringContaining(message) });
  expect(s.mic.stop).toHaveBeenCalledTimes(1);
  const sent = s.turns.length;
  await s.say();
  expect(s.turns).toHaveLength(sent);
}

describe("ending", () => {
  it("speaks the goodbye before it closes, saying times as people do", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.line({ type: "heard", heard: "that's all" });
    s.turns[0]!.line({ type: "say", text: "Goodbye at 17:00.", spoken: "Goodbye at 5." });
    s.turns[0]!.line({ type: "end" });
    s.turns[0]!.line({ type: "done" });
    expect(s.talk.state()).toMatchObject({ phase: "speaking", answer: "Goodbye at 17:00." });
    expect(s.replies[0]!.said).toEqual(["Goodbye at 5."]);
    await s.finishSpeaking();
    await expectClosed(s, "ended", "Goodbye");
  });

  it("ends when the owner says goodbye", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.line({ type: "heard", heard: "that's all" });
    s.turns[0]!.line({ type: "end" });
    s.turns[0]!.line({ type: "done" });
    await expectClosed(s, "ended", "Goodbye");
  });

  it("ends on End", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.talk.cancel();
    expect(s.mic.stop).toHaveBeenCalled();
    expect(s.turns[0]!.signal.aborted).toBe(true);
    expect(s.deps.speaker.cancel).toHaveBeenCalled();
    expect(s.deps.document.removeEventListener).toHaveBeenCalled();
  });

  it("ends after thirty seconds of silence", async () => {
    const s = setup();
    await s.start();
    await s.sound(29_000);
    expect(s.phase()).toBe("listening");
    await s.sound(1500);
    await expectClosed(s, "ended", "30 seconds");
  });

  it("counts silence from the end of each answer", async () => {
    const s = setup();
    await s.start();
    await s.sound(20_000);
    await s.say();
    await s.reply("hello", "Mr. Fool. Hello.");
    await s.finishSpeaking();
    await s.sound(20_000);
    expect(s.phase()).toBe("listening");
  });

  it("does not let knocks and empty clips hold it open", async () => {
    const s = setup();
    await s.start();
    await s.sound(15_000);
    await s.say();
    await s.reply("");
    await s.sound(8_000);
    await s.sound(120, 0.3);
    await s.sound(8_000);
    await expectClosed(s, "ended", "30 seconds");
  });

  it("does not cut off someone who starts at the last moment", async () => {
    const s = setup();
    await s.start();
    await s.sound(29_500);
    await s.say();
    expect(s.phase()).toBe("thinking");
  });

  it("ends after ten minutes", async () => {
    const s = setup();
    await s.start();
    for (let i = 0; i < 60 && s.phase() === "listening"; i++) {
      await s.say();
      if (s.phase() !== "thinking") break;
      await s.reply("hello", "Mr. Fool. Hello.");
      await vi.advanceTimersByTimeAsync(10_000);
      await s.finishSpeaking();
    }
    await expectClosed(s, "ended", "10 minutes");
  });

  it("ends when the app is hidden", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply("hello", "Mr. Fool. Hello.");
    s.hide();
    expect(s.deps.speaker.cancel).toHaveBeenCalled();
    await expectClosed(s, "ended", "hidden");
  });

  it("closes a microphone that opens after End", async () => {
    const s = setup();
    s.talk.start();
    s.talk.cancel();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.mic.stop).toHaveBeenCalled();
  });

  it("ends if the microphone is taken away", async () => {
    const s = setup();
    await s.start();
    s.lose();
    await expectClosed(s, "error", "microphone stopped");
  });

  it("ends if the microphone goes quiet altogether", async () => {
    const s = setup();
    await s.start();
    await vi.advanceTimersByTimeAsync(6000);
    await expectClosed(s, "error", "microphone stopped");
  });
});

describe("things going wrong", () => {
  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "No microphone"],
    ["NotSupportedError", "can't record"],
    ["AbortError", "couldn't start"],
  ])("explains %s plainly", async (name, words) => {
    const s = setup({ openMic: vi.fn(async () => { throw Object.assign(new Error("x"), { name }); }) });
    await s.start();
    expect(s.talk.state()).toMatchObject({ phase: "error", message: expect.stringContaining(words) });
  });

  it("says there is no internet, before recording or while sending", async () => {
    const off = setup({ online: () => false });
    off.talk.start();
    expect(off.talk.state().message).toContain("No internet");
    expect(off.deps.openMic).not.toHaveBeenCalled();

    const dropped = setup();
    await dropped.start();
    await dropped.say();
    dropped.turns[0]!.fail(new TypeError("Failed to fetch"));
    await vi.advanceTimersByTimeAsync(0);
    await expectClosed(dropped, "error", "No internet");
  });

  it("shows what the server says went wrong", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.fail(new Error("You've reached today's daily AI limit."));
    await vi.advanceTimersByTimeAsync(0);
    await expectClosed(s, "error", "daily AI limit");
    expect(s.deps.beat).toHaveBeenCalledWith("failed", undefined);
  });

  it("does not wait for ever on a reply that stops short", async () => {
    const s = setup();
    await s.start();
    await s.say();
    s.turns[0]!.finish();
    await vi.advanceTimersByTimeAsync(0);
    await expectClosed(s, "error", "went wrong");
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

describe("a reminder added by voice", () => {
  const added: Line = { type: "task", change: "added", title: "Call Mom", when: "Friday 25 December at 17:00" };
  const speakTask = async (s: ReturnType<typeof setup>) => {
    await s.start();
    await s.say();
    s.turns[0]!.line(added);
    await s.reply("Remind me", "Added.");
  };

  it("is shown with what was saved, and can be taken back with the button", async () => {
    const s = setup();
    await speakTask(s);
    expect(s.talk.state().task).toEqual({ change: "added", title: "Call Mom", when: "Friday 25 December at 17:00" });
    await s.talk.undo();
    expect(s.deps.undo).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    expect(s.talk.state().task).toMatchObject({ change: "removed", title: "Call Mom" });
    await s.talk.undo();
    expect(s.deps.undo).toHaveBeenCalledTimes(1);
  });

  it("says so when it could not be taken back", async () => {
    const s = setup({
      undo: async () => {
        throw new Error("There's nothing left to undo.");
      },
    });
    await speakTask(s);
    await s.talk.undo();
    expect(s.talk.state().task).toBe(null);
    expect(s.talk.state().answer).toBe("There's nothing left to undo.");
  });
});
