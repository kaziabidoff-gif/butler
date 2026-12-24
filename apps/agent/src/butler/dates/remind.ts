/**
 * When a reminder should come, and how that is said back. Voice, the task box and notes all
 * go through here, so a time means the same thing wherever it was given.
 */
import { zonedTimeToUtc } from "@talorys/shared";
import type { When } from "../voice/command";

const DEFAULT_HOUR = 9;

const format = (date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(date);
const dayOf = (date: Date, timeZone: string) => format(date, timeZone, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
const timeOf = (date: Date, timeZone: string) => format(date, timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function whenText(date: Date, timeZone: string): string {
  const time = timeOf(date, timeZone);
  // Midnight is said as the end of the day before, which is what it was asked as.
  return time === "00:00" ? `${dayOf(new Date(date.getTime() - 60_000), timeZone)} at midnight` : `${dayOf(date, timeZone)} at ${time}`;
}

/** A deadline with no time of its own is just its day. */
export const dueText = (date: Date, timeZone: string) => (timeOf(date, timeZone) === "23:59" ? dayOf(date, timeZone) : whenText(date, timeZone));

/**
 * The moment that was meant, or the one short question for what is missing. A reminder with a
 * day and no time comes at 9 am; a deadline (`needTime`) is asked about instead.
 */
export function settle(said: When, now: Date, timeZone: string, needTime = false): { at: Date } | { ask: string; keep: When } {
  const usual = !needTime && said.day !== null && said.hour === null && said.half !== "pm";
  const when: When = usual ? { day: said.day, hour: DEFAULT_HOUR, minute: 0, half: "am" } : said;
  const ask = (text: string, keep: When = said) => ({ ask: text, keep });

  if (!when.day) return ask(when.hour === null ? "Which day and time?" : "Which day?");
  const [y, m, d] = when.day.split("-").map(Number);
  const at = (hour: number) => zonedTimeToUtc(y!, m!, d!, hour, when.minute, timeZone);
  if (when.hour === null) return ask(`What time on ${format(at(12), timeZone, { weekday: "long" })}?`);
  if (!when.half) return ask(when.hour === 12 ? "12 noon, or another time?" : `${when.hour} in the morning or in the evening?`);

  const found = at(when.hour);
  if (found > now) return { at: found };
  if (usual) return ask(`${DEFAULT_HOUR} in the morning has passed today. What time?`, { ...said, half: null });
  return ask("That time has passed. Which day and time?", { day: null, hour: null, minute: 0, half: null });
}
