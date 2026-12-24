/** The browser's microphone, voice and network, as the conversation needs them. */
import { CSRF_HEADER, type ApiErrorBody } from "@talorys/shared";
import { pulse } from "../pulse";
import { createVoiceLog } from "./log";
import { createTalk, type Line, type Mic, type Speaker } from "./talk";

/** Safari's way of saying what the sound is for; other browsers have nothing to set. */
function audioSession(type: "play-and-record" | "playback" | "auto") {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/** iPhone and iPad, where speaking mutes an open microphone for good (WebKit bug 218815). */
const isAppleTouch = () => /iPad|iPhone|iPod/.test(navigator.userAgent ?? "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function openMic(onSamples: (samples: Float32Array, rate: number) => void, onLost: (why?: "muted" | "ended") => void): Promise<Mic> {
  const Context = window.AudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !Context || !window.AudioWorkletNode) {
    throw Object.assign(new Error("Recording is not supported"), { name: "NotSupportedError" });
  }
  const reopens = isAppleTouch();
  // Before the first await, so it happens inside the tap: iPhone starts sound no other way.
  const context = new Context();
  void context.resume();
  audioSession("play-and-record");
  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let node: AudioWorkletNode | undefined;
  let loaded = false;
  /** Numbers each opening, so nothing late from a closed one is heard. */
  let opening = 0;

  const drop = (old: MediaStream | undefined) => {
    for (const track of old?.getTracks() ?? []) {
      track.onended = null;
      track.onmute = null;
      track.stop();
    }
  };
  /** Closes the microphone, leaving the audio ready for the next one. */
  const close = () => {
    opening++;
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    source?.disconnect();
    drop(stream);
    stream = source = node = undefined;
  };
  const connect = async () => {
    const mine = ++opening;
    const late = () => mine !== opening;
    const opened = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (late()) return drop(opened);
    stream = opened;
    for (const track of opened.getAudioTracks()) {
      track.onended = () => !late() && onLost("ended");
      track.onmute = reopens ? () => !late() && onLost("muted") : null;
    }
    if (!loaded) {
      await context.audioWorklet.addModule("/butler-pcm.js");
      loaded = true;
    }
    const running = () => (context.state as string) === "running";
    if (reopens && !running()) {
      // It can be left "interrupted" by the voice.
      await context.resume();
      if (!running()) throw Object.assign(new Error("The audio is not running"), { name: "AudioNotRunning" });
    }
    if (late()) return;
    node = new AudioWorkletNode(context, "butler-pcm");
    node.port.onmessage = (event: MessageEvent<Float32Array>) => !late() && onSamples(event.data, context.sampleRate);
    source = context.createMediaStreamSource(opened);
    source.connect(node);
    // It writes no sound out; the connection only keeps it running.
    node.connect(context.destination);
  };
  const stop = () => {
    close();
    void context.close();
    audioSession("auto");
  };
  try {
    await connect();
  } catch (error) {
    stop();
    throw error;
  }
  const mic: Mic = {
    stop,
    mute(muted) {
      for (const track of stream?.getAudioTracks() ?? []) track.enabled = !muted;
      // Speaking can leave the audio interrupted on iPhone.
      if (!muted) void context.resume();
    },
  };
  if (!reopens) return mic;
  return {
    ...mic,
    release() {
      close();
      audioSession("playback");
    },
    reopen() {
      // Set first: WebKit refuses the microphone while the session is for playback.
      audioSession("play-and-record");
      // Also straight away, while a tap that interrupted the voice still counts.
      void context.resume();
      return connect();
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
        // iPhone sometimes never says it has finished. Once its time is up and the phone no
        // longer says it is speaking, or at the latest after twice that, it is cancelled: a
        // stuck one blocks every later one.
        const giveUp = () => {
          if (current !== utterance) return;
          clear();
          synth.cancel();
          on.stuck?.();
          next();
        };
        timers.push(setTimeout(() => !synth.speaking && giveUp(), at + 3000));
        timers.push(setTimeout(giveUp, at * 2 + 5000));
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
    log: createVoiceLog(localStorage),
  });
