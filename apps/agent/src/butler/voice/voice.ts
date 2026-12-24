/**
 * POST /api/butler/voice: the signed-in app sends a short recording and gets back the words and
 * an answer about open tasks. Read-only. The audio and the words are never stored or logged.
 */
import { AppError } from "../../api/errors";
import { readRawBodyLimited } from "../../events/normalization";
import type { Services } from "../../services/container";
import type { AIProvider } from "../../ai/provider";
import { ANSWER_DEADLINE_MS, withDeadline } from "../ask/model";
import { respond } from "../ask/respond";
import { speakable } from "../ask/speech";

export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";
/** 16 kHz mono WAV is 32 kB a second, so this is a little over the 30 seconds the app records. */
const MAX_AUDIO_BYTES = 1_100_000;
const MAX_PER_MINUTE = 6;
const TRANSCRIBE_DEADLINE_MS = 15_000;
const MAX_QUESTION = 500;

export type Transcriber = (audio: Uint8Array, signal: AbortSignal) => Promise<string>;

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export const workersAiTranscriber =
  (ai: Ai): Transcriber =>
  async (audio, signal) =>
    (await ai.run(WHISPER_MODEL, { audio: base64(audio), language: "en", vad_filter: true }, { signal })).text;

/** A sliding minute, held in memory like the other limits. */
export class VoiceRate {
  private recent: number[] = [];

  allow(now = Date.now()): boolean {
    this.recent = this.recent.filter((t) => now - t < 60_000);
    if (this.recent.length >= MAX_PER_MINUTE) return false;
    this.recent.push(now);
    return true;
  }
}

const isWav = (bytes: Uint8Array) => {
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  return bytes.length > 44 && tag(0) === "RIFF" && tag(8) === "WAVE";
};

export interface VoiceDeps {
  services: Services;
  transcribe: Transcriber | null;
  provider: () => AIProvider | null;
  rate: VoiceRate;
}

export async function handleVoice(request: Request, deps: VoiceDeps): Promise<{ heard: string; answer: string }> {
  const started = Date.now();
  const { services: s, transcribe, rate } = deps;
  if (!transcribe) throw new AppError("AI_UNAVAILABLE", "Voice needs Workers AI, which isn't available here.");
  if (request.headers.get("content-type")?.split(";")[0] !== "audio/wav") throw new AppError("VALIDATION_ERROR", "That isn't a recording I can read.");
  if (!rate.allow()) throw new AppError("RATE_LIMITED", "Too many questions at once. Try again in a minute.");
  const audio = await readRawBodyLimited(request, MAX_AUDIO_BYTES);
  if (!isWav(audio)) throw new AppError("VALIDATION_ERROR", "That isn't a recording I can read.");
  if (!s.usage.reserveAi(s.settings.get().limits)) throw new AppError("AI_LIMIT_REACHED", "You've reached today's daily AI limit.");

  let text: string | "timeout";
  try {
    text = await withDeadline((signal) => transcribe(audio, signal), TRANSCRIBE_DEADLINE_MS);
  } catch {
    text = "timeout";
  }
  if (text === "timeout") {
    console.error("butler.voice.transcribe_failed");
    s.usage.increment({ ai_errors: 1 });
    throw new AppError("SERVICE_UNAVAILABLE", "I couldn't make out the recording just now. Try again, or type instead.");
  }

  const heard = text.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
  if (!heard) return { heard: "", answer: "" };
  return { heard, answer: speakable(await respond(s, deps.provider, heard, ANSWER_DEADLINE_MS - (Date.now() - started))) };
}
