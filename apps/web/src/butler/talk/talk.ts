/**
 * One question to the star: listen, send, speak. It owns every way of stopping, and knows nothing
 * about the browser: the microphone, the voice and the network are handed in.
 */
import type { Beat } from "../life";
import { downsample, encodeWav, loudness, SAMPLE_RATE } from "./wav";

export const MAX_SECONDS = 30;
/** Below this the recording holds no speech. */
const SILENCE = 0.012;
/** Least time between two rings. */
const RING_GAP = 150;

export type Phase = "starting" | "listening" | "thinking" | "speaking" | "answered" | "error";
export interface TalkState {
  phase: Phase;
  heard: string;
  answer: string;
  error: string;
}
export interface Mic {
  stop(): void;
}
export interface Speaker {
  /** Called inside the tap: iPhone only allows speech that a tap started. */
  prime(): void;
  speak(text: string, onWord: () => void, onEnd: () => void): void;
  cancel(): void;
}
export interface TalkDeps {
  openMic(onSamples: (samples: Float32Array, rate: number) => void): Promise<Mic>;
  send(audio: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<{ heard: string; answer: string }>;
  speaker: Speaker;
  online(): boolean;
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  beat(beat: Beat, power?: number): void;
}
export type Talk = ReturnType<typeof createTalk>;

const OFFLINE = "No internet connection. Check it and try again.";
const MIC_ERRORS: Record<string, string> = {
  NotAllowedError: "The microphone is blocked. Allow it for this app in your device's settings, then try again.",
  SecurityError: "The microphone is blocked. Allow it for this app in your device's settings, then try again.",
  NotFoundError: "No microphone was found.",
  NotSupportedError: "This browser can't record audio.",
};

export function createTalk(deps: TalkDeps) {
  let state: TalkState = { phase: "starting", heard: "", answer: "", error: "" };
  const listeners = new Set<() => void>();
  const abort = new AbortController();
  let cancelled = false;
  let mic: Mic | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;
  let chunks: Float32Array[] = [];
  let length = 0;
  let peak = 0;
  let sounding = false;
  let lastRing = 0;

  const set = (next: Partial<TalkState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const closeMic = () => {
    clearTimeout(limit);
    mic?.stop();
    mic = undefined;
  };
  const fail = (error: string) => {
    closeMic();
    set({ phase: "error", error });
    deps.beat("failed", undefined);
  };
  const recording = () => !cancelled && (state.phase === "starting" || state.phase === "listening");

  const onSamples = (samples: Float32Array, rate: number) => {
    if (!recording() || length >= MAX_SECONDS * SAMPLE_RATE) return;
    const chunk = downsample(samples, rate);
    chunks.push(chunk.slice());
    length += chunk.length;
    const level = loudness(chunk);
    peak = Math.max(peak, level);
    // One ring as each sound starts; it has to fall quiet before the next.
    if (level < SILENCE * 2) sounding = false;
    else if (!sounding && Date.now() - lastRing >= RING_GAP) {
      sounding = true;
      lastRing = Date.now();
      deps.beat("sound", Math.min(1, 0.45 + level * 4));
    }
  };

  const onVisibility = () => {
    if (!deps.document.hidden || cancelled) return;
    if (recording()) fail("Stopped because the app was hidden.");
    else if (state.phase === "speaking") {
      deps.speaker.cancel();
      set({ phase: "answered" });
    }
  };

  const answer = (reply: { heard: string; answer: string }) => {
    if (cancelled) return;
    if (!reply.heard) return fail("I didn't catch any words. Try again, or type instead.");
    deps.beat("completed", undefined);
    if (deps.document.hidden) return set({ ...reply, phase: "answered" });
    set({ ...reply, phase: "speaking" });
    deps.speaker.speak(
      reply.answer,
      () => deps.beat("text", undefined),
      () => {
        if (!cancelled && state.phase === "speaking") set({ phase: "answered" });
      },
    );
  };

  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Must be called straight from a tap. */
    start() {
      deps.speaker.prime();
      deps.document.addEventListener("visibilitychange", onVisibility);
      if (!deps.online()) return fail(OFFLINE);
      deps.openMic(onSamples).then(
        (opened) => {
          if (!recording()) return opened.stop();
          mic = opened;
          set({ phase: "listening" });
          limit = setTimeout(() => this.done(), MAX_SECONDS * 1000);
        },
        (error: Error) => {
          if (recording()) fail(MIC_ERRORS[error.name] ?? "The microphone couldn't start. Try again, or type instead.");
        },
      );
    },
    done() {
      if (cancelled || state.phase !== "listening") return;
      closeMic();
      if (peak < SILENCE) return fail("I didn't hear anything. Try again, or type instead.");
      const samples = new Float32Array(length);
      let at = 0;
      for (const chunk of chunks) {
        samples.set(chunk, at);
        at += chunk.length;
      }
      chunks = [];
      set({ phase: "thinking" });
      deps.send(encodeWav(samples.subarray(0, MAX_SECONDS * SAMPLE_RATE), SAMPLE_RATE), abort.signal).then(answer, (error: Error) => {
        if (!cancelled) fail(error instanceof TypeError || !deps.online() ? OFFLINE : error.message);
      });
    },
    cancel() {
      if (cancelled) return;
      cancelled = true;
      closeMic();
      chunks = [];
      abort.abort();
      deps.speaker.cancel();
      deps.document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
