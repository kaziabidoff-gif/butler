/** The browser's microphone, voice and network, as the talk needs them. */
import { CSRF_HEADER, type ApiErrorBody } from "@talorys/shared";
import { pulse } from "../pulse";
import { createTalk, type Mic, type Speaker } from "./talk";

export async function openMic(onSamples: (samples: Float32Array, rate: number) => void): Promise<Mic> {
  const Context = window.AudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !Context || !window.AudioWorkletNode) {
    throw Object.assign(new Error("Recording is not supported"), { name: "NotSupportedError" });
  }
  // Before the first await, so it happens inside the tap: iPhone starts sound no other way.
  const context = new Context();
  void context.resume();
  let stream: MediaStream | undefined;
  let node: AudioWorkletNode | undefined;
  const stop = () => {
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    for (const track of stream?.getTracks() ?? []) track.stop();
    void context.close();
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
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
  return { stop };
}

export function browserSpeaker(): Speaker {
  const synth = typeof window === "undefined" ? undefined : window.speechSynthesis;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let current: SpeechSynthesisUtterance | undefined;
  const clear = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    current = undefined;
  };
  return {
    prime() {
      if (!synth) return;
      synth.cancel();
      synth.speak(new SpeechSynthesisUtterance(""));
    },
    speak(text, onWord, onEnd) {
      clear();
      if (!synth) return onEnd();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      current = utterance;
      const finish = () => {
        if (current !== utterance) return;
        clear();
        onEnd();
      };
      let at = 0;
      const estimate = text.split(/\s+/).map((word) => {
        const start = at;
        at += 120 + word.length * 48 + (/[.,?;:]$/.test(word) ? 400 : 30);
        return start;
      });
      // Some voices never report words; then the glow follows an estimate.
      let reported = false;
      utterance.onboundary = () => {
        reported = true;
        onWord();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      utterance.onstart = () => {
        for (const start of estimate) timers.push(setTimeout(() => !reported && onWord(), start + 250));
      };
      // iPhone sometimes never says it has finished.
      timers.push(setTimeout(finish, at * 2 + 5000));
      synth.speak(utterance);
    },
    cancel() {
      clear();
      synth?.cancel();
    },
  };
}

async function sendAudio(audio: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<{ heard: string; answer: string }> {
  const res = await fetch("/api/butler/voice", {
    method: "POST",
    credentials: "same-origin",
    headers: { [CSRF_HEADER]: "1", "content-type": "audio/wav" },
    body: audio,
    signal,
  });
  if (res.status === 401) throw new Error("You've been signed out. Reload the page to sign in.");
  const body = (await res.json().catch(() => null)) as ({ heard: string; answer: string } & Partial<ApiErrorBody>) | null;
  if (!res.ok || !body) throw new Error(body?.error?.message ?? "Something went wrong. Try again, or type instead.");
  return body;
}

export const newTalk = () =>
  createTalk({ openMic, send: sendAudio, speaker: browserSpeaker(), online: () => navigator.onLine, document, beat: pulse });
