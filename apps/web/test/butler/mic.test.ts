import { afterEach, describe, expect, it, vi } from "vitest";
import { browserSpeaker, openMic, sendAudio } from "../../src/butler/talk/browser";

function fakeBrowser({ failWorklet = false } = {}) {
  const track = { stop: vi.fn(), enabled: true, onended: null as (() => void) | null };
  const session = { type: "auto" };
  const context = {
    sampleRate: 48_000,
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    audioWorklet: { addModule: vi.fn(async () => { if (failWorklet) throw new Error("no"); }) },
    createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
  };
  const node = { port: { onmessage: null as ((e: { data: Float32Array }) => void) | null, close: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  const made: string[] = [];
  // Stand-ins for constructors: `new` on them gives the fakes above.
  class Context {
    constructor() {
      made.push("context");
      Object.assign(this, context);
    }
  }
  class Node {
    port = node.port;
    connect = node.connect;
    disconnect = node.disconnect;
  }
  vi.stubGlobal("window", { AudioContext: Context, AudioWorkletNode: Node });
  vi.stubGlobal("AudioWorkletNode", Node);
  vi.stubGlobal("navigator", { audioSession: session, mediaDevices: { getUserMedia: vi.fn(async () => { made.push("stream"); return { getTracks: () => [track], getAudioTracks: () => [track] }; }) } });
  return { track, context, node, made, session };
}

afterEach(() => vi.unstubAllGlobals());

describe("the microphone", () => {
  it("prepares sound inside the tap, then passes samples on", async () => {
    const b = fakeBrowser();
    const onSamples = vi.fn();
    const opening = openMic(onSamples, vi.fn());
    expect(b.made[0]).toBe("context");
    expect(b.context.resume).toHaveBeenCalled();
    await opening;
    b.node.port.onmessage!({ data: new Float32Array(4) });
    expect(onSamples).toHaveBeenCalledWith(expect.any(Float32Array), 48_000);
  });

  it("releases the microphone completely when stopped", async () => {
    const b = fakeBrowser();
    (await openMic(vi.fn(), vi.fn())).stop();
    expect(b.track.stop).toHaveBeenCalled();
    expect(b.context.close).toHaveBeenCalled();
    expect(b.node.port.onmessage).toBeNull();
  });

  it("releases it if setting up fails halfway", async () => {
    const b = fakeBrowser({ failWorklet: true });
    await expect(openMic(vi.fn(), vi.fn())).rejects.toThrow();
    expect(b.track.stop).toHaveBeenCalled();
    expect(b.context.close).toHaveBeenCalled();
  });

  it("says when the browser cannot record", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    await expect(openMic(vi.fn(), vi.fn())).rejects.toMatchObject({ name: "NotSupportedError" });
  });
});

describe("one stream for the whole conversation", () => {
  it("mutes by switching the track off, and wakes the audio again after", async () => {
    const b = fakeBrowser();
    const mic = await openMic(vi.fn(), vi.fn());
    b.context.resume.mockClear();
    mic.mute(true);
    expect(b.track.enabled).toBe(false);
    expect(b.track.stop).not.toHaveBeenCalled();
    mic.mute(false);
    expect(b.track.enabled).toBe(true);
    expect(b.context.resume).toHaveBeenCalled();
  });

  it("says when the microphone is taken away", async () => {
    const b = fakeBrowser();
    const onLost = vi.fn();
    await openMic(vi.fn(), onLost);
    b.track.onended!();
    expect(onLost).toHaveBeenCalled();
  });

  it("asks the phone to play and record together, then lets go", async () => {
    const b = fakeBrowser();
    const mic = await openMic(vi.fn(), vi.fn());
    expect(b.session.type).toBe("play-and-record");
    mic.stop();
    expect(b.session.type).toBe("auto");
  });
});

function fakeVoice() {
  const spoken: { text: string; volume: number; onstart?: () => void; onend?: () => void; onboundary?: () => void }[] = [];
  class Utterance {
    lang = "";
    volume = 1;
    constructor(public text: string) {}
  }
  const synth = { speak: vi.fn((u: (typeof spoken)[number]) => void spoken.push(u)), cancel: vi.fn() };
  vi.stubGlobal("window", { speechSynthesis: synth });
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  const on = { start: vi.fn(), word: vi.fn(), done: vi.fn() };
  return { spoken, synth, on };
}

describe("the voice", () => {
  it("speaks sentences in turn as they arrive, at full volume", () => {
    const v = fakeVoice();
    const reply = browserSpeaker().open(v.on);
    reply.add("One.");
    reply.add("Two.");
    expect(v.spoken.map((u) => u.text)).toEqual(["One."]);
    expect(v.spoken[0]!.volume).toBe(1);
    v.spoken[0]!.onstart!();
    v.spoken[0]!.onend!();
    expect(v.spoken.map((u) => u.text)).toEqual(["One.", "Two."]);
    v.spoken[1]!.onstart!();
    v.spoken[1]!.onend!();
    expect(v.on.done).not.toHaveBeenCalled();
    reply.close();
    expect(v.on.done).toHaveBeenCalledTimes(1);
    expect(v.on.start).toHaveBeenCalledTimes(1);
  });

  it("waits for a sentence still on its way", () => {
    const v = fakeVoice();
    const reply = browserSpeaker().open(v.on);
    reply.add("One.");
    v.spoken[0]!.onend!();
    reply.add("Two.");
    reply.close();
    expect(v.on.done).not.toHaveBeenCalled();
    v.spoken[1]!.onend!();
    expect(v.on.done).toHaveBeenCalledTimes(1);
  });

  it("does not wait for ever when the phone never says it finished", () => {
    vi.useFakeTimers();
    const v = fakeVoice();
    const reply = browserSpeaker().open(v.on);
    reply.add("One.");
    reply.close();
    vi.advanceTimersByTime(20_000);
    expect(v.on.done).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("goes silent and stays silent when cancelled", () => {
    const v = fakeVoice();
    const speaker = browserSpeaker();
    const reply = speaker.open(v.on);
    reply.add("One.");
    reply.add("Two.");
    speaker.cancel();
    v.spoken[0]!.onend!();
    reply.add("Three.");
    reply.close();
    expect(v.synth.cancel).toHaveBeenCalled();
    expect(v.spoken).toHaveLength(1);
    expect(v.on.done).not.toHaveBeenCalled();
  });
});

describe("reading the answer", () => {
  it("hands over each line as it arrives, even split across packets", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const part of ['{"type":"heard","he', 'ard":"hi"}\n{"type":"say","text":"Hello."}\n', '{"type":"done"}\n']) c.enqueue(new TextEncoder().encode(part));
        c.close();
      },
    });
    const fetch = vi.fn(async () => new Response(body));
    vi.stubGlobal("fetch", fetch);
    const lines: unknown[] = [];
    await sendAudio(new Uint8Array(4), "abc", new AbortController().signal, (l) => lines.push(l));
    expect(lines).toEqual([{ type: "heard", heard: "hi" }, { type: "say", text: "Hello." }, { type: "done" }]);
    expect((fetch.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers["x-butler-conversation"]).toBe("abc");
  });

  it("shows the server's words for an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "Too many questions at once." } }, { status: 429 })));
    await expect(sendAudio(new Uint8Array(4), "abc", new AbortController().signal, vi.fn())).rejects.toThrow("Too many questions");
  });
});
