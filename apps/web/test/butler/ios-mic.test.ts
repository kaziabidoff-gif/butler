/**
 * The iPhone as seen on iOS 27 (WebKit bug 218815): speaking mutes the microphone's track, which
 * never unmutes and stays "live", and the voice may never say it has ended. The real microphone,
 * voice and conversation code run here against that stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browserSpeaker, openMic } from "../../src/butler/talk/browser";
import { createVoiceLog, readVoiceLog } from "../../src/butler/talk/log";
import { createTalk, type Line } from "../../src/butler/talk/talk";

const LOST = "I lost the microphone. Tap the star.";

interface Track {
  muted: boolean;
  stopped: boolean;
  enabled: boolean;
  readyState: string;
  onmute: (() => void) | null;
  onended: (() => void) | null;
  stop(): void;
}

function webkit(opts: { iphone?: boolean; muteEvent?: boolean } = {}) {
  const { iphone = true, muteEvent = false } = opts;
  const tracks: Track[] = [];
  const session = { type: "auto" };
  const state = { refuse: 0, hang: false, context: "running", resumes: true, mostOpen: 0 };
  const open = () => tracks.filter((t) => !t.stopped).length;
  let held: (() => void) | null = null;
  const getUserMedia = vi.fn(async () => {
    // WebKit refuses the microphone while the session is only for playback.
    if (session.type === "playback") throw Object.assign(new Error("no"), { name: "NotAllowedError" });
    if (state.refuse > 0) {
      state.refuse--;
      throw Object.assign(new Error("no"), { name: "NotAllowedError" });
    }
    if (state.hang) await new Promise<void>((resolve) => (held = resolve));
    const track: Track = {
      muted: false,
      stopped: false,
      enabled: true,
      readyState: "live",
      onmute: null,
      onended: null,
      stop() {
        this.stopped = true;
        this.readyState = "ended";
      },
    };
    tracks.push(track);
    state.mostOpen = Math.max(state.mostOpen, open());
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  });

  let feed: ((samples: Float32Array) => void) | null = null;
  class Context {
    sampleRate = 16_000;
    destination = {};
    get state() {
      return state.context;
    }
    resume = async () => {
      if (state.resumes) state.context = "running";
    };
    close = async () => {};
    audioWorklet = { addModule: async () => {} };
    createMediaStreamSource = (stream: { getAudioTracks(): Track[] }) => {
      const track = stream.getAudioTracks()[0]!;
      return {
        connect: (node: Node) => {
          feed = (samples) => {
            if (!track.stopped) node.port.onmessage?.({ data: track.muted || !track.enabled ? new Float32Array(samples.length) : samples });
          };
        },
        disconnect: () => {},
      };
    };
  }
  class Node {
    port = { onmessage: null as ((e: { data: Float32Array }) => void) | null };
    connect() {}
    disconnect() {}
  }

  const utterances: { text: string; onstart?: () => void; onend?: () => void }[] = [];
  const synth = {
    speaking: false,
    speak: vi.fn((u: (typeof utterances)[number]) => {
      utterances.push(u);
      for (const track of tracks) {
        if (track.stopped) continue;
        track.muted = true;
        if (muteEvent) track.onmute?.();
      }
      if (!u.text) return;
      synth.speaking = true;
      u.onstart?.();
    }),
    cancel: vi.fn(() => {
      synth.speaking = false;
    }),
  };

  vi.stubGlobal("window", { AudioContext: Context, AudioWorkletNode: Node, speechSynthesis: synth });
  vi.stubGlobal("AudioWorkletNode", Node);
  vi.stubGlobal("SpeechSynthesisUtterance", class { lang = ""; volume = 1; constructor(public text: string) {} });
  vi.stubGlobal("navigator", { userAgent: iphone ? "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X)" : "Chrome", audioSession: session, mediaDevices: { getUserMedia } });
  return { tracks, session, state, open, synth, getUserMedia, utterances, release: () => held?.(), feed: (s: Float32Array) => feed?.(s) };
}

function setup(opts?: Parameters<typeof webkit>[0]) {
  const phone = webkit(opts);
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const turns: ((line: Line) => void)[] = [];
  const talk = createTalk({
    openMic,
    send: (_audio, _id, _signal, onLine) => new Promise<void>(() => void turns.push(onLine)),
    speaker: browserSpeaker(),
    undo: async () => {},
    online: () => true,
    document: { hidden: false, addEventListener: () => {}, removeEventListener: () => {} },
    beat: () => {},
    now: () => Date.now(),
    id: () => "11111111-1111-4111-8111-111111111111",
    log: createVoiceLog(storage),
  });
  const block = (level: number) => new Float32Array(683).fill(level);
  /** The microphone delivers blocks for as long as its track is connected. */
  const sound = async (ms: number, level: (i: number) => number = () => 0.002) => {
    for (let i = 0; i < ms / 43; i++) {
      phone.feed(block(level(i)));
      await vi.advanceTimersByTimeAsync(43);
    }
  };
  const s = {
    phone,
    talk,
    turns,
    sound,
    log: () => readVoiceLog(storage),
    phase: () => talk.state().phase,
    speak: () => sound(1000, (i) => (i % 5 === 4 ? 0.002 : 0.2)),
    start: async () => {
      talk.start();
      await vi.advanceTimersByTimeAsync(0);
      await sound(200);
    },
    say: async () => {
      await s.speak();
      await sound(1200);
    },
    reply: async () => {
      const line = turns.at(-1)!;
      line({ type: "heard", heard: "hello" });
      line({ type: "say", text: "Certainly." });
      line({ type: "done" });
      await vi.advanceTimersByTimeAsync(0);
    },
    /** The voice never says it ended; wait out its time limit, then let the microphone open. */
    outlast: async () => {
      for (let i = 0; i < 100 && talk.state().phase === "speaking"; i++) await vi.advanceTimersByTimeAsync(250);
      await sound(500);
    },
  };
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the iPhone's microphone", () => {
  it("hears ten turns in a row, with one stream at a time and none left open", async () => {
    const s = setup();
    await s.start();
    for (let turn = 0; turn < 10; turn++) {
      expect([turn, s.phase(), s.talk.state().message]).toEqual([turn, "listening", ""]);
      await s.say();
      expect(s.phase()).toBe("thinking");
      expect(s.phone.open()).toBe(0);
      expect(s.phone.session.type).toBe("playback");
      await s.reply();
      expect(s.phase()).toBe("speaking");
      await s.outlast();
      expect(s.phone.synth.cancel).toHaveBeenCalled();
    }
    expect(s.turns).toHaveLength(10);
    s.talk.cancel();
    expect(s.phone.open()).toBe(0);
    expect(s.phone.state.mostOpen).toBe(1);
    expect(s.phone.session.type).toBe("auto");
    expect(s.log()).toHaveLength(5);
  });

  it("says Listening only once real sound arrives", async () => {
    const s = setup();
    s.talk.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(s.phase()).toBe("starting");
    // A first track that only ever gives exact silence is not hearing; it opens another.
    s.phone.tracks[0]!.muted = true;
    await s.sound(2600);
    expect(s.phase()).toBe("listening");
    expect(s.phone.getUserMedia).toHaveBeenCalledTimes(2);
    s.talk.cancel();
    expect(s.phone.open()).toBe(0);
  });

  it("reopens once when the track mutes while listening", async () => {
    const s = setup({ muteEvent: true });
    await s.start();
    const before = s.phone.getUserMedia.mock.calls.length;
    const track = s.phone.tracks.at(-1)!;
    track.muted = true;
    track.onmute?.();
    await s.sound(300);
    expect(s.phase()).toBe("listening");
    expect(s.phone.getUserMedia).toHaveBeenCalledTimes(before + 1);
    s.talk.cancel();
  });

  it("gives up in plain words when reopening is refused, with nothing left open", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply();
    s.phone.state.refuse = 9;
    await s.outlast();
    expect(s.phase()).toBe("error");
    expect(s.talk.state().message).toBe(LOST);
    expect(s.phone.open()).toBe(0);
    expect(s.phone.session.type).toBe("auto");
    expect(s.log().at(-1)!.events.map(([name]) => name)).toContain("refused");
  });

  it("carries on when only the first try is refused", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply();
    s.phone.state.refuse = 1;
    await s.outlast();
    expect(s.phase()).toBe("listening");
    s.talk.cancel();
  });

  it("resumes an interrupted AudioContext, and gives up if it will not run", async () => {
    for (const resumes of [true, false]) {
      const s = setup();
      await s.start();
      await s.say();
      await s.reply();
      s.phone.state.context = "interrupted";
      s.phone.state.resumes = resumes;
      await s.outlast();
      expect(s.phase()).toBe(resumes ? "listening" : "error");
      s.talk.cancel();
      expect(s.phone.open()).toBe(0);
    }
  });

  it("gives up when opening never returns, and closes what arrives late", async () => {
    const s = setup();
    await s.start();
    await s.say();
    await s.reply();
    s.phone.state.hang = true;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(s.talk.state().message).toBe(LOST);
    s.phone.release();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.phone.open()).toBe(0);
  });

  it("can be tapped in the middle of every step", async () => {
    const s = setup();
    s.talk.start();
    s.talk.tap(); // opening
    await vi.advanceTimersByTimeAsync(0);
    await s.sound(2600);
    await s.speak();
    s.talk.tap(); // listening: done
    expect(s.phase()).toBe("thinking");
    s.talk.tap(); // thinking
    expect(s.phase()).toBe("thinking");
    await s.reply();
    s.talk.tap(); // speaking: interrupt
    await vi.advanceTimersByTimeAsync(0);
    s.talk.tap(); // opening again
    await s.sound(600);
    expect(s.phase()).toBe("listening");
    expect(s.phone.state.mostOpen).toBe(1);
    s.talk.cancel();
    expect(s.phone.open()).toBe(0);
  });

  it("ends at any step with the microphone closed, and ignores what comes after", async () => {
    for (const step of ["opening", "listening", "thinking", "speaking", "reopening"]) {
      const s = setup();
      s.talk.start();
      await vi.advanceTimersByTimeAsync(0);
      if (step !== "opening") await s.sound(2600);
      if (["thinking", "speaking", "reopening"].includes(step)) await s.say();
      if (step === "speaking" || step === "reopening") await s.reply();
      if (step === "reopening") {
        s.phone.state.hang = true;
        s.talk.tap();
      }
      s.talk.cancel();
      s.phone.release();
      s.turns.at(-1)?.({ type: "say", text: "late" });
      for (const track of s.phone.tracks) track.onended?.();
      await vi.advanceTimersByTimeAsync(20_000);
      expect(s.phone.open(), step).toBe(0);
      expect(s.talk.state().message, step).toBe("");
      vi.unstubAllGlobals();
    }
  });
});

describe("other browsers", () => {
  it("keep their one stream for the whole conversation", async () => {
    const s = setup({ iphone: false });
    s.phone.synth.speak.mockImplementation(() => {});
    await s.start();
    for (let turn = 0; turn < 3; turn++) {
      await s.say();
      await s.reply();
      await s.outlast();
      expect(s.phase()).toBe("listening");
    }
    expect(s.phone.getUserMedia).toHaveBeenCalledTimes(1);
    s.talk.cancel();
    expect(s.phone.open()).toBe(0);
  });
});
