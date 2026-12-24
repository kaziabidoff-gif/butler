/**
 * Reads a deadline out of a dictated note, with fixed rules and no AI.
 * A wrong date is worse than none, so a phrase counts only when it follows
 * "due", "by", "before" or "on", or ends the note.
 */
import { getZonedParts, isValidCalendarDate, zonedTimeToUtc } from "@talorys/shared";

/** A calendar day, held as UTC midnight so that day arithmetic is safe. */
type Day = Date;

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const MONTH = `(${MONTHS.join("|")})`;
const ORDINAL = "(?:st|nd|rd|th)?";
const DAY_MS = 86_400_000;

const day = (year: number, month: number, date: number): Day => new Date(Date.UTC(year, month - 1, date));
const addDays = (from: Day, n: number): Day => new Date(from.getTime() + n * DAY_MS);

/** A date written without a year means the next one, today included. */
function calendarDay(today: Day, month: number, date: number, year?: string): Day | null {
  if (year) {
    const y = year.length === 2 ? 2000 + Number(year) : Number(year);
    return isValidCalendarDate(y, month, date) ? day(y, month, date) : null;
  }
  // Eight years is the longest wait for a 29 February.
  for (let y = today.getUTCFullYear(); y <= today.getUTCFullYear() + 8; y++) {
    if (isValidCalendarDate(y, month, date) && day(y, month, date) >= today) return day(y, month, date);
  }
  return null;
}

const monthNumber = (name: string) => MONTHS.indexOf(name.toLowerCase()) + 1;

interface Phrase {
  pattern: string;
  resolve(groups: (string | undefined)[], today: Day): Day | null;
}

const PHRASES: Phrase[] = [
  { pattern: "(today|tonight)", resolve: (_g, today) => today },
  { pattern: "tomorrow", resolve: (_g, today) => addDays(today, 1) },
  {
    // "Friday" is the coming one, today included. "next Friday" is the one after.
    pattern: `(next\\s+)?(${WEEKDAYS.join("|")})`,
    resolve: ([next, name], today) => {
      const ahead = (WEEKDAYS.indexOf(name!.toLowerCase()) - today.getUTCDay() + 7) % 7;
      return addDays(today, ahead + (next ? 7 : 0));
    },
  },
  {
    pattern: "in\\s+(\\d{1,3})\\s+(day|week)s?",
    resolve: ([n, unit], today) => addDays(today, Number(n) * (unit!.toLowerCase() === "week" ? 7 : 1)),
  },
  {
    pattern: `(?:the\\s+)?(\\d{1,2})${ORDINAL}(?:\\s+of)?\\s+${MONTH}(?:,?\\s+(\\d{4}))?`,
    resolve: ([d, month, year], today) => calendarDay(today, monthNumber(month!), Number(d), year),
  },
  {
    pattern: `${MONTH}\\s+(\\d{1,2})${ORDINAL}(?:,?\\s+(\\d{4}))?`,
    resolve: ([month, d, year], today) => calendarDay(today, monthNumber(month!), Number(d), year),
  },
  {
    // Number-only dates are day first. Without a year only "/" counts, so "chapters 3-4" is safe.
    pattern: "(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![/\\d])",
    resolve: ([d, month, year], today) => calendarDay(today, Number(month), Number(d), year),
  },
  {
    pattern: "(\\d{1,2})([-.])(\\d{1,2})\\2(\\d{4}|\\d{2})",
    resolve: ([d, , month, year], today) => calendarDay(today, Number(month), Number(d), year),
  },
];

const TIME = "(?:(\\d{1,2})(?:[:.](\\d{2}))?\\s*([ap])\\.?m\\b\\.?|([01]?\\d|2[0-3]):([0-5]\\d))";
const TIME_BEFORE = new RegExp(`(?:\\bat\\s+)?\\b${TIME}\\s*$`, "i");
const TIME_AFTER = new RegExp(`^\\s*,?\\s*(?:(?:at|by)\\s+)?${TIME}(?![\\w:])`, "i");
const TRIGGER = /\b(due|by|before|on)\b\s*:?\s*$/i;
const NOTHING_LEFT = /^[\s.!?]*$/;

interface Time {
  hour: number;
  minute: number;
}

function readTime(m: RegExpMatchArray | null): Time | null {
  if (!m) return null;
  const [, h12, min12, meridiem, h24, min24] = m;
  if (h24 !== undefined) return { hour: Number(h24), minute: Number(min24) };
  const hour = Number(h12);
  const minute = Number(min12 ?? 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return { hour: (hour % 12) + (meridiem!.toLowerCase() === "p" ? 12 : 0), minute };
}

interface Match {
  trigger: string | null;
  index: number;
  date: Day;
  time: Time | null;
}

/** Returns the deadline named in `text`, as heard at `now` in `timeZone`, or null. */
export function parseDue(text: string, now: Date, timeZone: string): Date | null {
  const p = getZonedParts(now, timeZone);
  const today = day(p.year, p.month, p.day);
  const matches: Match[] = [];

  for (const phrase of PHRASES) {
    const re = new RegExp(`(?<![\\w/.-])(?:${phrase.pattern})(?![\\w'’-])`, "gi");
    for (const m of text.matchAll(re)) {
      // A time may sit before the trigger's date ("due at 5 pm Friday") or after it.
      let before = text.slice(0, m.index);
      let trigger = TRIGGER.exec(before);
      if (trigger) before = before.slice(0, trigger.index);
      const timeBefore = TIME_BEFORE.exec(before);
      if (timeBefore && !trigger) trigger = TRIGGER.exec(before.slice(0, timeBefore.index));

      let after = text.slice(m.index + m[0].length);
      const timeAfter = TIME_AFTER.exec(after);
      if (timeAfter) after = after.slice(timeAfter[0].length);

      if (!trigger && !NOTHING_LEFT.test(after)) continue;
      const date = phrase.resolve(m.slice(1), today);
      if (!date) continue;
      matches.push({
        trigger: trigger?.[1]?.toLowerCase() ?? null,
        index: m.index,
        date,
        time: readTime(timeAfter) ?? readTime(timeBefore),
      });
    }
  }

  matches.sort((a, b) => a.index - b.index);
  const chosen = matches.find((m) => m.trigger === "due") ?? matches.at(-1);
  if (!chosen) return null;
  const { date, time } = chosen;
  return zonedTimeToUtc(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    // No time given means by the end of that day, as elsewhere in Talorys.
    time?.hour ?? 23,
    time?.minute ?? 59,
    timeZone,
  );
}

/** Every day named anywhere in `text`, with where it was named. The caller decides what they mean. */
export function findDays(text: string, now: Date, timeZone: string): { index: number; length: number; year: number; month: number; day: number }[] {
  const p = getZonedParts(now, timeZone);
  const today = day(p.year, p.month, p.day);
  return PHRASES.flatMap((phrase) =>
    [...text.matchAll(new RegExp(`(?<![\\w/.-])(?:${phrase.pattern})(?![\\w'’-])`, "gi"))].flatMap((m) => {
      const date = phrase.resolve(m.slice(1), today);
      return date ? [{ index: m.index, length: m[0].length, year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }] : [];
    }),
  );
}
