/**
 * POST /api/butler/voice: the signed-in app sends one turn of a conversation and gets back, as
 * lines of JSON, the words heard and then the answer a sentence at a time. The one thing it can
 * change is a reminder the owner asks for (tasks.ts). The audio is never stored or logged, and
 * the words are not either; the last few turns stay in memory for follow-ups.
 */
import { AppError } from "../../api/errors";
import { readRawBodyLimited } from "../../events/normalization";
import type { Services } from "../../services/container";
import type { AIProvider } from "../../ai/provider";
import { ALLOWANCE_GONE, isAllowanceError, type Topic } from "../ask/general";
import { ANSWER_DEADLINE_MS, withDeadline } from "../ask/model";
import { MAX_READ } from "../ask/answer";
import { respondInPieces } from "../ask/respond";
import { plain } from "../ask/speech";
import { goodbye, isPlain, type Kind, voicing } from "../ask/style";
import type { Conversation, Conversations } from "./conversation";
import { endsConversation, isFromSilence } from "./phrases";
import { createSentences } from "./sentences";
import { handleTaskWords } from "./tasks";

export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";
/** 16 kHz mono WAV is 32 kB a second, so this is a little over the 30 seconds the app records. */
const MAX_AUDIO_BYTES = 1_100_000;
const MAX_PER_MINUTE = 15;
const TRANSCRIBE_DEADLINE_MS = 15_000;
const MAX_QUESTION = 500;
const MAX_SENTENCES = 2;
const MAX_GENERAL_SENTENCES = 3;
/** An answer to "Want the rest?". */
const YES = /^(?:(?:yes|yeah|yep|sure|okay|ok|please|go on|carry on|read them|read the rest|the rest|tell me the rest)[,.! ]*)+(?:please)?[.! ]*$/i;
const NO = /^(?:no|nope|no thanks|no thank you|not now)[.! ]*$/i;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  conversations: Conversations;
}

export async function handleVoice(request: Request, deps: VoiceDeps): Promise<Response> {
  const started = Date.now();
  const { services: s, transcribe, rate } = deps;
  if (!transcribe) throw new AppError("AI_UNAVAILABLE", "Voice needs Workers AI, which isn't available here.");
  if (request.headers.get("content-type")?.split(";")[0] !== "audio/wav") throw new AppError("VALIDATION_ERROR", "That isn't a recording I can read.");
  const id = request.headers.get("x-butler-conversation");
  if (!id || !ID.test(id)) throw new AppError("VALIDATION_ERROR", "That isn't a recording I can read.");
  const conversation = deps.conversations.open(id);
  if (!conversation) throw new AppError("RATE_LIMITED", "This conversation has reached 10 minutes. Tap the star to start another.");
  if (!rate.allow()) throw new AppError("RATE_LIMITED", "Too many questions at once. Try again in a minute.");
  const audio = await readRawBodyLimited(request, MAX_AUDIO_BYTES);
  if (!isWav(audio)) throw new AppError("VALIDATION_ERROR", "That isn't a recording I can read.");
  if (!s.usage.reserveAi(s.settings.get().limits)) throw new AppError("AI_LIMIT_REACHED", "You've reached today's daily AI limit.");

  let text: string | "timeout";
  try {
    text = await withDeadline((signal) => transcribe(audio, signal), TRANSCRIBE_DEADLINE_MS);
  } catch (error) {
    if (isAllowanceError(error)) throw new AppError("AI_LIMIT_REACHED", ALLOWANCE_GONE);
    text = "timeout";
  }
  if (text === "timeout") {
    console.error("butler.voice.transcribe_failed");
    s.usage.increment({ ai_errors: 1 });
    throw new AppError("SERVICE_UNAVAILABLE", "I couldn't make out the recording just now. Try again, or type instead.");
  }

  const words = text.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
  const heard = isFromSilence(words) ? "" : words;
  return lines(async (send) => {
    const end = endsConversation(heard);
    send({ type: "heard", heard });
    if (end) {
      const turn = voicing(s, "");
      send({ type: "say", ...turn.line(goodbye, "plain") });
      turn.done();
      send({ type: "end" });
    }
    else if (heard) await answer(deps, conversation, heard, ANSWER_DEADLINE_MS - (Date.now() - started), send);
    send({ type: "done" });
  });
}

type Send = (line: object) => void;

/** Sends the answer as it is ready: a few sentences, in Butler's manner. */
async function answer(deps: VoiceDeps, conversation: Conversation, heard: string, deadlineMs: number, send: Send): Promise<void> {
  const sentences = createSentences();
  const said: string[] = [];
  let about: Topic = "tasks";
  const turn = voicing(deps.services, heard);
  const say = (text: string, kind: Kind = "answer", always = false) => {
    const body = plain(text, turn.mayUseTitle);
    const most = about === "general" ? MAX_GENERAL_SENTENCES : MAX_SENTENCES;
    if (!body || (!always && said.length >= most)) return;
    said.push(body);
    send({ type: "say", ...turn.line(body, isPlain(body) ? "plain" : kind) });
  };
  const offered = conversation.voice.rest;
  conversation.voice.rest = undefined;
  try {
    if (offered && NO.test(heard)) return say("All right.", "plain");
    if (offered && YES.test(heard)) {
      const more = offered.slice(MAX_READ);
      if (more.length) conversation.voice.rest = more;
      return say(`${offered.slice(0, MAX_READ).join("; ")}.${more.length ? " Want the rest?" : ""}`);
    }
    // Fixed rules first: adding, undoing and correcting never reach a model.
    const done = await handleTaskWords(deps.services, conversation.voice, heard);
    if (done) {
      if (done.task) send({ type: "task", ...done.task });
      say(done.say, done.task ? "confirm" : done.say.endsWith("?") ? "plain" : "answer");
      return;
    }
    for await (const part of respondInPieces(deps.services, deps.provider, heard, deadlineMs, conversation.turns, turn.mayUseTitle)) {
      // Code answers are lists, not prose, so they are not cut or counted.
      if ("about" in part) about = part.about;
      else if ("whole" in part) {
        conversation.voice.rest = part.rest;
        say(part.whole);
      }
      else if ("piece" in part) for (const sentence of sentences.push(part.piece)) say(sentence);
      else {
        // What is left of the answer comes before what is added to it.
        say(sentences.rest());
        say(part.after, "plain", true);
      }
    }
    say(sentences.rest());
  } finally {
    turn.done();
    if (said.length) conversation.add({ question: heard, answer: said.join(" "), about });
  }
}

function lines(write: (send: Send) => Promise<void>): Response {
  const encoder = new TextEncoder();
  let gone = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // The app may stop listening, when the owner interrupts; the turn still finishes.
      const send: Send = (line) => {
        if (!gone) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      try {
        await write(send);
      } catch {
        console.error("butler.voice.answer_failed");
      }
      if (!gone) controller.close();
    },
    cancel() {
      gone = true;
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
