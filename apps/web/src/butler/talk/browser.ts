/** The browser's microphone, voice and network, as the conversation needs them. */
import { CSRF_HEADER, type ApiErrorBody } from "@talorys/shared";
import { pulse } from "../pulse";
import { createTalk, type Line, type Mic, type Speaker } from "./talk";

/** Safari's way of saying what the sound is for; other browsers have nothing to set. */
function audioSession(type: "play-and-record" | "auto") {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

export async function openMic(onSamples: (samples: Float32Array, rate: number) => void, onLost: () => void): Promise<Mic> {
  const Context = window.AudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !Context || !window.AudioWorkletNode) {
    throw Object.assign(new Error("Recording is not supported"), { name: "NotSupportedError" });
  }
  // Before the first await, so it happens inside the tap: iPhone starts sound no other way.
  const context = new Context();
  void context.resume();
  audioSession("play-and-record");
  let stream: MediaStream | undefined;
  let node: AudioWorkletNode | undefined;
  const stop = () => {
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    for (const track of stream?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    void context.close();
    audioSession("auto");
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    for (const track of stream.getAudioTracks()) track.onended = onLost;
    await context.audioWorklet.addModule("/butler-pcm.js");
    node = new AudioWorkletNode(context, "butler-pcm");
    node.port.onmessage = (event: MessageEvent<Float32Array>) => onSamples(event.data, context.sampleRate);
    context.createMediaStreamSource(stream).connect(node);
    // It writes no sound out; the connection only keeps it running.
    node.connect(context.destination);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    stop,
    mute(muted) {
      for (const track of stream?.getAudioTracks() ?? []) track.enabled = !muted;
      // Speaking can leave the audio interrupted on iPhone.
      if (!muted) void context.resume();
    },
  };
}

export function browserSpeaker(): Speaker {
  const synth = typeof window === "undefined" ? undefined : window.speechSynthesis;
  /** Cancels whatever reply is in progress. */
  let drop = () => {};

  return {
    prime() {
      if (!synth) return;
      synth.cancel();
      synth.speak(new SpeechSynthesisUtterance(""));
    },
    /** One reply, its sentences spoken one after another as they arrive. */
    open(on) {
      drop();
      const waiting: string[] = [];
      let timers: ReturnType<typeof setTimeout>[] = [];
      let current: SpeechSynthesisUtterance | undefined;
      let closed = false;
      let over = false;
      let started = false;

      const clear = () => {
        for (const timer of timers) clearTimeout(timer);
        timers = [];
        current = undefined;
      };
      const start = () => {
        if (started) return;
        started = true;
        on.start();
      };
      const next = () => {
        if (over || current) return;
        const text = waiting.shift();
        if (text === undefined) {
          if (!closed) return;
          over = true;
          return on.done();
        }
        if (!synth) {
          start();
          return next();
        }
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.volume = 1;
        current = utterance;
        const finish = () => {
          if (current !== utterance) return;
          clear();
          next();
        };
        let at = 0;
        const estimate = text.split(/\s+/).map((word) => {
          const from = at;
          at += 120 + word.length * 48 + (/[.,?;:]$/.test(word) ? 400 : 30);
          return from;
        });
        // Some voices never report words; then the glow follows an estimate.
        let reported = false;
        utterance.onboundary = () => {
          reported = true;
          on.word();
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        utterance.onstart = () => {
          start();
          for (const from of estimate) timers.push(setTimeout(() => !reported && on.word(), from + 250));
        };
        // iPhone sometimes never says it has finished.
        timers.push(setTimeout(finish, at * 2 + 5000));
        synth.speak(utterance);
      };
      drop = () => {
        over = true;
        waiting.length = 0;
        clear();
      };
      return {
        add(text) {
          if (over) return;
          waiting.push(text);
          next();
        },
        close() {
          closed = true;
          next();
        },
      };
    },
    cancel() {
      drop();
      synth?.cancel();
    },
  };
}

export async function sendAudio(audio: Uint8Array<ArrayBuffer>, conversation: string, signal: AbortSignal, onLine: (line: Line) => void): Promise<void> {
  const res = await fetch("/api/butler/voice", {
    method: "POST",
    credentials: "same-origin",
    headers: { [CSRF_HEADER]: "1", "content-type": "audio/wav", "x-butler-conversation": conversation },
    body: audio,
    signal,
  });
  if (res.status === 401) throw new Error("You've been signed out. Reload the page to sign in.");
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
    throw new Error(body?.error?.message ?? "Something went wrong. Try again, or type instead.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    text += decoder.decode(value, { stream: true });
    const lines = text.split("\n");
    text = lines.pop()!;
    for (const line of lines) if (line) onLine(JSON.parse(line) as Line);
  }
}

export async function undoTask(conversation: string): Promise<void> {
  const res = await fetch("/api/butler/voice/undo", { method: "POST", credentials: "same-origin", headers: { [CSRF_HEADER]: "1", "x-butler-conversation": conversation } });
  if (res.ok) return;
  const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  throw new Error(body?.error?.message ?? "That couldn't be undone just now.");
}

export const newTalk = () =>
  createTalk({
    openMic,
    send: sendAudio,
    speaker: browserSpeaker(),
    undo: undoTask,
    online: () => navigator.onLine,
    document,
    beat: pulse,
    now: () => performance.now(),
    id: () => crypto.randomUUID(),
  });
