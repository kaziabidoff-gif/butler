/**
 * Questions that are not about the owner's tasks. Fixed rules decide which is which, so a
 * general question is sent to the model with no task, note or memory beside it. The owner can
 * switch these off and limit them a day; task questions are never stopped by that.
 */
import { getZonedParts } from "@talorys/shared";
import { z } from "zod";
import type { Services } from "../../services/container";

export const generalSchema = z.object({ enabled: z.boolean(), limit: z.number().int().min(1).max(500) });
export type General = z.infer<typeof generalSchema>;

const CONFIG = "butler.general";
const DAY = "butler.general.day";

export const readGeneral = (s: Services): General => generalSchema.safeParse(s.settings.getJson(CONFIG)).data ?? { enabled: true, limit: 50 };
export const saveGeneral = (s: Services, config: General) => s.settings.setJson(CONFIG, config);

export type Topic = "tasks" | "general";

const ABOUT_TASKS =
  /\b(?:tasks?|to ?dos?|to-dos?|due(?! to\b)|deadlines?|overdue|reminders?|remind me|agenda|urgent|priorit(?:y|ies|ise|ize)|which one|my (?:day|week|list|plate|schedule)|am i (?:busy|free|behind)|should i (?:do|start|finish|work on)|do i (?:have|need)|have i (?:got|finished)|left to do)\b/i;
/** Words that point back at what was just said. */
const POINTS_BACK = /^(?:and|also|what about|how about)\b|\b(?:it|that|those|them|this one|the (?:first|second|third|next|last) one|more)\b/i;
/** The owner asking about their own affairs, which a word from a task title can then be about. */
const OWN = /\b(?:i|i'm|i've|my|when|today|tomorrow|tonight)\b/i;
const COMMON = new Set(["about", "from", "with", "this", "that", "your", "will", "have", "make", "send", "call", "what", "take", "time", "them", "then", "into", "over"]);
const words = (text: string) => text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];

export function isTaskQuestion(question: string, titles: readonly string[], before: Topic | null): boolean {
  if (ABOUT_TASKS.test(question)) return true;
  if (before === "tasks" && POINTS_BACK.test(question)) return true;
  if (!OWN.test(question)) return false;
  const said = new Set(words(question));
  return titles.some((title) => words(title).some((word) => !COMMON.has(word) && said.has(word)));
}

const RECENT =
  /\b(?:news|headlines?|weather|forecast|will it (?:rain|snow)|raining|exchange rate|share price|stock (?:price|market)|price of .+ (?:today|now)|(?:what|how much)(?:'s| is) the price of|who won|score of|latest|recently|right now|currently|yesterday|this (?:week|month|year)'s)\b/i;
const CLOCK = /\b(?:time|date|day) is it\b/i;
export const needsTheInternet = (question: string) => RECENT.test(question.replace(/’/g, "'")) && !CLOCK.test(question);

const PROFESSIONAL =
  /\b(?:health|doctor|medicines?|medication|dose|dosage|pain|symptoms?|fever|disease|illness|sick|diet|pregnan\w+|legal|law|lawsuit|sue|visa|tax(?:es)?|invest\w*|loan|debt|mortgage|insurance|crypto\w*)\b/i;
export const needsProfessional = (question: string) => PROFESSIONAL.test(question);
export const PROFESSIONAL_NOTE = "That's general only, so check with a professional.";
export const alreadyAdvises = (answer: string) => /\b(?:professional|doctor|pharmacist|lawyer|adviser|advisor|accountant)\b/i.test(answer);

export const NO_INTERNET = "I can't check that, as I have no internet.";
export const SWITCHED_OFF = "General questions are switched off. You can turn them on in Settings, under Voice.";
export const ALLOWANCE_GONE = "Today's free Cloudflare AI allowance is used up. Reminders and questions about your tasks still work when you type or use Siri.";
export const limitReached = (limit: number) => `You've had today's ${limit} general questions. I can still answer about your tasks.`;

export const isAllowanceError = (error: unknown) =>
  (error as { code?: string } | null)?.code === "AI_QUOTA_EXHAUSTED" || /4006|free allocation|neurons/i.test(String((error as Error | null)?.message ?? ""));

interface Count {
  day: string;
  used: number;
}

/** The owner's day, not the server's. */
function today(s: Services, now: Date): string {
  const { year, month, day } = getZonedParts(now, s.settings.get().timezone);
  return `${year}-${month}-${day}`;
}

export function usedToday(s: Services, now = new Date()): number {
  const count = s.settings.getJson<Count>(DAY);
  return count?.day === today(s, now) ? count.used : 0;
}

const count = (s: Services, used: number, now: Date) => s.settings.setJson(DAY, { day: today(s, now), used } satisfies Count);

/** Counts one question. `notice` is set on the one that reaches 80 percent of the limit. */
export function takeQuestion(s: Services, now = new Date()): { refused: string } | { notice: string | null } {
  const { enabled, limit } = readGeneral(s);
  if (!enabled) return { refused: SWITCHED_OFF };
  const used = usedToday(s, now);
  if (used >= limit) return { refused: limitReached(limit) };
  count(s, used + 1, now);
  const at = Math.ceil(limit * 0.8);
  return { notice: used + 1 === at && at < limit ? `That's ${at} of today's ${limit} general questions.` : null };
}

/** For a question the model never got to. */
export const giveBack = (s: Services, now = new Date()) => count(s, Math.max(0, usedToday(s, now) - 1), now);
