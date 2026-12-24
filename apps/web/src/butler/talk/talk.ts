/**
 * A hands-free conversation with the star: listen, think, speak, listen again, on one microphone.
 * It owns every way of ending, and knows nothing about the browser: the microphone, the voice and
 * the network are handed in.
 */
import type { Beat } from "../life";
import { createEar } from "./vad";
import { downsample, encodeWav, loudness, SAMPLE_RATE } from "./wav";

export const QUIET_MS = 30_000;
export const CONVERSATION_MS = 10 * 60_000;
/** Ignored after the app's own voice stops, so its last echo is not taken for the owner. */
const ECHO_MS = 300;
const INTERRUPT_ECHO_MS = 150;
/** An open microphone delivers many blocks a second; this long without one means it is gone. */
const DEAD_MIC_MS = 5000;
/** A ring is sent out for sounds above this. */
const RING_LEVEL = 0.024;
const RING_GAP = 150;

export type Phase = "starting" | "listening" | "thinking" | "speaking" | "ended" | "error";
/** A reminder the server just added, changed or removed at the owner's word. */
export interface TaskChange {
  change: "added" | "changed" | "removed";
  title: string;
  when?: string;
}
export type Line = ({ type: "task" } & TaskChange) | { type: "heard"; heard: string } | { type: "say"; text: string } | { type: "end" } | { type: "done" };
/** Milliseconds from the end of the owner's speech to the start of the voice, step by step. */
export interface Timing {
  pause: number;
  transcribe: number;
  answer: number;
  voice: number;
  total: number;
}
export interface TalkState {
  phase: Phase;
  heard: string;
  answer: string;
  /** Why it ended, or what went wrong. */
  message: string;
  timing: Timing | null;
  task: TaskChange | null;
}
export interface Mic {
  stop(): void;
  mute(muted: boolean): void;
}
export interface Reply {
  add(text: string): void;
  /** Nothing more is coming; `done` follows the last word. */
  close(): void;
}
export interface Speaker {
  /** Called inside the tap: iPhone only allows speech that a tap started. */
  prime(): void;
  open(on: { start(): void; word(): void; done(): void }): Reply;
  cancel(): void;
}
export interface TalkDeps {
  openMic(onSamples: (samples: Float32Array, rate: number) => void, onLost: () => void): Promise<Mic>;
  send(audio: Uint8Array<ArrayBuffer>, conversation: string, signal: AbortSignal, onLine: (line: Line) => void): Promise<void>;
  speaker: Speaker;
  /** Takes back the reminder this conversation added. */
  undo(conversation: string): Promise<void>;
  online(): boolean;
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  beat(beat: Beat, power?: number): void;
  now(): number;
  id(): string;
}
export type Talk = ReturnType<typeof createTalk>;

const OFFLINE = "No internet connection. Check it and try again.";
const MIC_GONE = "The microphone stopped. Start again.";
const BROKEN = "Something went wrong. Try again, or type instead.";
const MIC_ERRORS: Record<string, string> = {
  NotAllowedError: "The microphone is blocked. Allow it for this app in your device's settings, then try again.",
  SecurityError: "The microphone is blocked. Allow it for this app in your device's settings, then try again.",
  NotFoundError: "No microphone was found.",
  NotSupportedError: "This browser can't record audio.",
};

export function createTalk(deps: TalkDeps) {
  let state: TalkState = { phase: "starting", heard: "", answer: "", message: "", timing: null, task: null };
  const listeners = new Set<() => void>();
  const conversation = deps.id();
  const ear = createEar();
  let over = false;
  let mic: Mic | undefined;
  /** Numbers each turn, so nothing late from an old one is acted on. */
  let turn = 0;
  let request: AbortController | undefined;
  let quietSince = 0;
  /** Sound still to be ignored, in milliseconds. */
  let skip = 0;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  let deadTimer: ReturnType<typeof setTimeout> | undefined;
  let limitTimer: ReturnType<typeof setTimeout> | undefined;
  let sounding = false;
  let lastRing = 0;

  const set = (next: Partial<TalkState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  /** Stops everything. The one way out, so the microphone is closed however it ends. */
  const close = () => {
    over = true;
    turn++;
    clearTimeout(quietTimer);
    clearTimeout(deadTimer);
    clearTimeout(limitTimer);
    request?.abort();
    mic?.stop();
    mic = undefined;
    ear.reset();
    deps.speaker.cancel();
    deps.document.removeEventListener("visibilitychange", onVisibility);
  };
  const end = (message: string) => {
    if (over) return;
    close();
    set({ phase: "ended", message });
  };
  const fail = (message: string) => {
    if (over) return;
    close();
    set({ phase: "error", message });
    deps.beat("failed", undefined);
  };
  const onVisibility = () => {
    if (deps.document.hidden) end("Ended because the app was hidden.");
  };

  const watchMic = () => {
    clearTimeout(deadTimer);
    deadTimer = setTimeout(() => fail(MIC_GONE), DEAD_MIC_MS);
  };
  const quietLeft = () => QUIET_MS - (deps.now() - quietSince);
  const endIfQuiet = () => {
    // Someone who has just started speaking is not silent.
    if (state.phase === "listening" && !ear.hearing() && quietLeft() <= 0) end("Ended after 30 seconds of silence.");
  };

  /** `fresh` starts the 30 seconds again; a clip with no words in it does not. */
  const listen = (fresh: boolean, echo = 0) => {
    if (over) return;
    turn++;
    if (fresh) quietSince = deps.now();
    skip = echo;
    ear.reset();
    mic?.mute(false);
    set({ phase: "listening" });
    watchMic();
    clearTimeout(quietTimer);
    quietTimer = setTimeout(endIfQuiet, Math.max(0, quietLeft()));
    endIfQuiet();
  };

  const think = (samples: Float32Array, quietMs: number) => {
    const mine = ++turn;
    const stopped = deps.now() - quietMs;
    const sent = deps.now();
    let heardAt = sent;
    let saidAt = sent;
    let reply: Reply | undefined;
    let complete = false;
    clearTimeout(quietTimer);
    clearTimeout(deadTimer);
    mic?.mute(true);
    request = new AbortController();
    set({ phase: "thinking", timing: null });
    if (!deps.online()) return fail(OFFLINE);

    const current = () => !over && mine === turn;
    const onLine = (line: Line) => {
      if (!current()) return;
      if (line.type === "task") {
        const { type: _, ...task } = line;
        set({ task });
      } else if (line.type === "heard") {
        heardAt = deps.now();
        if (line.heard) set({ heard: line.heard, answer: "" });
      } else if (line.type === "end") end("Goodbye.");
      else if (line.type === "say") {
        if (!reply) {
          saidAt = deps.now();
          reply = deps.speaker.open({
            start: () => {
              if (!current()) return;
              const now = deps.now();
              set({ timing: { pause: sent - stopped, transcribe: heardAt - sent, answer: saidAt - heardAt, voice: now - saidAt, total: now - stopped } });
            },
            word: () => current() && deps.beat("text", undefined),
            done: () => current() && listen(true, ECHO_MS),
          });
          set({ phase: "speaking", answer: line.text });
          deps.beat("completed", undefined);
        } else set({ answer: `${state.answer} ${line.text}` });
        reply.add(line.text);
      } else {
        complete = true;
        if (reply) reply.close();
        else listen(false);
      }
    };

    deps.send(encodeWav(samples, SAMPLE_RATE), conversation, request.signal, onLine).then(
      () => {
        if (current() && !complete) fail(BROKEN);
      },
      (error: Error) => {
        if (current()) fail(error instanceof TypeError || !deps.online() ? OFFLINE : error.message);
      },
    );
  };

  const onSamples = (samples: Float32Array, rate: number) => {
    // While it thinks or speaks, nothing is listened to.
    if (over || state.phase !== "listening") return;
    watchMic();
    const block = downsample(samples, rate);
    if (skip > 0) {
      skip -= (block.length / SAMPLE_RATE) * 1000;
      return;
    }
    const level = loudness(block);
    // One ring as each sound starts; it has to fall quiet before the next.
    if (level < RING_LEVEL) sounding = false;
    else if (!sounding && deps.now() - lastRing >= RING_GAP) {
      sounding = true;
      lastRing = deps.now();
      deps.beat("sound", Math.min(1, 0.45 + level * 4));
    }
    const heard = ear.feed(block);
    if (heard?.type === "utterance") think(heard.samples, heard.quietMs);
    else if (heard?.type === "ignored") endIfQuiet();
  };

  const done = () => {
    if (over || state.phase !== "listening") return;
    const samples = ear.take();
    if (samples) think(samples, 0);
  };
  const interrupt = () => {
    if (over || state.phase !== "speaking") return;
    turn++;
    request?.abort();
    deps.speaker.cancel();
    listen(true, INTERRUPT_ECHO_MS);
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
      limitTimer = setTimeout(() => end("Ended after 10 minutes."), CONVERSATION_MS);
      deps.openMic(onSamples, () => fail(MIC_GONE)).then(
        (opened) => {
          if (over) return opened.stop();
          mic = opened;
          listen(true);
        },
        (error: Error) => fail(MIC_ERRORS[error.name] ?? "The microphone couldn't start. Try again, or type instead."),
      );
    },
    done,
    /** The star: finishes a turn while listening, cuts the voice off while speaking. */
    tap() {
      if (state.phase === "listening") done();
      else interrupt();
    },
    /** The Undo button. */
    async undo() {
      const task = state.task;
      if (!task || task.change === "removed") return;
      set({ task: { ...task, change: "removed" } });
      try {
        await deps.undo(conversation);
      } catch (error) {
        set({ task: null, answer: (error as Error).message });
      }
    },
    /** End, Close and leaving the screen. */
    cancel() {
      if (!over) close();
    },
  };
}
