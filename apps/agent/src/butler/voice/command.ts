/**
 * What the owner asked for, read from their spoken words by fixed rules and no model: add a
 * reminder, undo it, or change its time. Whatever was not clearly said is left empty.
 */
import { getZonedParts, zonedTimeToUtc } from "@talorys/shared";
import { findDays } from "../dates/parse";

export type Half = "am" | "pm";
export interface When {
  /** YYYY-MM-DD in the owner's timezone. */
  day: string | null;
  /** 0 to 23 once `half` is known; 1 to 12 as heard while it is not. */
  hour: number | null;
  minute: number;
  half: Half | null;
}
/**
 * `at`: remind at `when`, which is also the due time. `own`: remind at `when`, due at `due`.
 * `rule`: `when` is a deadline, and the reminder follows the deadline rule.
 */
export type Kind = "at" | "own" | "rule";
export interface Add {
  kind: "add";
  as: Kind;
  title: string;
  when: When;
  /** The deadline of an `own` reminder. */
  due: Date | null;
  /** Said instead of saving, when the deadline itself was unclear. */
  problem?: string;
}
export type Command = Add | { kind: "undo" } | { kind: "change"; rest: string } | { kind: "remind"; rest: string };

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const CONNECTOR = "(?:\\b(?:on|at|by|before|due|for)\\s+)?";
const NOON = /\b(?:at\s+)?(?:noon|midday)\b/gi;
/** Times that are not read: better to ask than to get them wrong. */
const UNCLEAR = /\b(?:at\s+)?(?:half past \w+|(?:a )?quarter (?:past|to) \w+)\b/gi;
/** Midnight ends the day it is named with. */
const MIDNIGHT = /\b(?:at\s+)?midnight\b/gi;
const AMOUNTS: Record<string, number> = { a: 1, an: 1, "half an": 0.5, fifteen: 15, twenty: 20, thirty: 30, "forty five": 45, "forty-five": 45 };
for (const [i, n] of NUMBERS.entries()) AMOUNTS[n] = i + 1;
/** "In 20 minutes", "in an hour and a half", "in 1 hour and 30 minutes". */
const RELATIVE = new RegExp(`\\bin\\s+(\\d{1,3}|${Object.keys(AMOUNTS).sort((a, b) => b.length - a.length).join("|")})\\s+(minute|min|hour)s?(?:\\s+and\\s+(a half|\\d{1,2}\\s+minutes?))?\\b`, "gi");
/** "Next week" names no day, so it does not stay in the title. */
const VAGUE = /\b(?:next (?:week|month)|(?:this|next) weekend)\b/gi;
const PERIODS: [RegExp, Half, string?][] = [
  [/\b(?:this\s+)?tonight\b/gi, "pm", "today"],
  [/\bthis\s+morning\b/gi, "am", "today"],
  [/\bthis\s+(?:afternoon|evening)\b/gi, "pm", "today"],
  [/\bin\s+the\s+morning\b|(?<=\b(?:today|tomorrow|day)\s)morning\b/gi, "am"],
  [/\bin\s+the\s+(?:afternoon|evening)\b|(?<=\b(?:today|tomorrow|day)\s)(?:afternoon|evening)\b|\bat\s+night\b/gi, "pm"],
  [/\b(?:in\s+the\s+)?morning\b(?=\W*$)/gi, "am"],
  [/\b(?:evening|afternoon)\b(?=\W*$)/gi, "pm"],
];
/** `5 pm`, `5:30 p.m.`, `17:30`, and after "at" a bare `10`. */
const TIMES = new RegExp(`${CONNECTOR}(?<![\\w:./-])(\\d{1,2})(?:[:.](\\d{2}))?\\s*([ap])\\.?\\s?m\\b\\.?|${CONNECTOR}(?<![\\w:./-])(\\d{1,2}):(\\d{2})(?![\\w:])|\\bat\\s+(\\d{1,2})(?![\\w:/-])(?!\\.\\d)`, "gi");
const BARE = /(?<![\w:./-])(\d{1,2})(?![\w:/-])(?!\.\d)/g;
const FILLER = /\b(?:at|on|by|the|in|for|please|make|it|it's|its|that|to|and|um|uh|yes|let's|say|o'clock)\b/gi;

interface Found {
  hour: number;
  minute: number;
  half: Half | null;
}

function readClock(hour: number, minute: number, meridiem: string | undefined, padded: boolean): Found | null {
  if (minute > 59) return null;
  if (meridiem) return hour >= 1 && hour <= 12 ? { hour: (hour % 12) + (meridiem.toLowerCase() === "p" ? 12 : 0), minute, half: meridiem.toLowerCase() === "p" ? "pm" : "am" } : null;
  if (hour > 23) return null;
  // 17:00, 00:30 and 09:00 say which half of the day; 9 and 9:00 do not.
  return hour > 12 || hour === 0 || padded ? { hour, minute, half: hour < 12 ? "am" : "pm" } : { hour, minute, half: null };
}

/** An hour heard without am or pm, once the part of the day is known. */
export function inHalf(hour: number, half: Half, night = false): number {
  // "2 at night" is in the small hours, "9 at night" is not.
  if (night && hour < 5) return hour;
  return (hour % 12) + (half === "pm" ? 12 : 0);
}

export interface Heard extends When {
  /** The words that were not about the day or time. */
  rest: string;
  /** Nothing but a day or a time was said. */
  only: boolean;
  /** "Midnight", with no day named beside it. */
  midnight: boolean;
}

const ymd = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
export const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function readWhen(text: string, now: Date, timeZone: string, opts: { bare?: boolean } = {}): Heard {
  let rest = text
    .replace(/\bo'?clock\b/gi, "")
    .replace(new RegExp(`\\b(at|to)\\s+(${NUMBERS.join("|")})\\b`, "gi"), (_, word: string, n: string) => `${word} ${NUMBERS.indexOf(n.toLowerCase()) + 1}`)
    .replace(/\b(?:the\s+)?day after tomorrow\b/gi, "in 2 days");
  const times: (Found | null)[] = [];
  const halves = new Set<Half>();
  const night = /\bat\s+night\b/i.test(rest);
  let impliedDay: string | null = null;
  const cut = (pattern: RegExp, seen: (m: RegExpMatchArray) => void) => {
    rest = rest.replace(pattern, (...args) => {
      seen(args as unknown as RegExpMatchArray);
      return " ";
    });
  };

  let moment: Date | null = null;
  let midnight = false;
  cut(RELATIVE, (m) => {
    const [, amount, unit, extra] = m;
    const n = AMOUNTS[amount!.toLowerCase()] ?? Number(amount);
    const each = unit!.toLowerCase() === "hour" ? 60 : 1;
    const more = !extra ? 0 : extra.toLowerCase() === "a half" ? each / 2 : Number.parseInt(extra, 10);
    moment = new Date(Math.ceil((now.getTime() + (n * each + more) * 60_000) / 60_000) * 60_000);
    const p = getZonedParts(moment, timeZone);
    times.push({ hour: p.hour, minute: p.minute, half: p.hour < 12 ? "am" : "pm" });
  });
  cut(MIDNIGHT, () => {
    midnight = true;
    times.push({ hour: 0, minute: 0, half: "am" });
  });
  cut(VAGUE, () => {});
  cut(UNCLEAR, () => times.push(null));
  cut(NOON, () => times.push({ hour: 12, minute: 0, half: "pm" }));
  for (const [pattern, half, day] of PERIODS) {
    cut(pattern, () => {
      halves.add(half);
      if (day) impliedDay = day;
    });
  }
  cut(TIMES, (m) => {
    const [, h12, m12, meridiem, h24, m24, at] = m;
    if (meridiem) times.push(readClock(Number(h12), Number(m12 ?? 0), meridiem, false));
    else if (h24 !== undefined) times.push(readClock(Number(h24), Number(m24), undefined, /^0\d/.test(h24)));
    else times.push(readClock(Number(at), 0, undefined, false));
  });

  // Days are looked for once the times are gone. "tonight" was one of them.
  const source = impliedDay ? `${rest} today` : rest;
  const found = findDays(source, now, timeZone);
  const days = new Set(found.map((d) => ymd(d.year, d.month, d.day)));
  if (moment) {
    const p = getZonedParts(moment, timeZone);
    days.add(ymd(p.year, p.month, p.day));
  }
  rest = source;
  for (const d of [...found].sort((a, b) => b.index - a.index)) {
    const before = rest.slice(0, d.index).replace(new RegExp(`${CONNECTOR}$`, "i"), "");
    rest = `${before} ${rest.slice(d.index + d.length)}`;
  }
  if (opts.bare && !times.length) cut(BARE, (m) => times.push(readClock(Number(m[1]), 0, undefined, false)));

  // Two different answers are no answer.
  const distinct = new Set(times.map((t) => (t ? `${t.hour}:${t.minute}:${t.half}` : "unclear")));
  const time = distinct.size === 1 ? times[0]! : null;
  let half = halves.size === 1 ? [...halves][0]! : null;
  let hour = time?.hour ?? null;
  if (time && !time.half && half) hour = inHalf(time.hour, half, night);
  if (time?.half) half = time.half;

  rest = rest.replace(/\s+/g, " ").trim();
  const only = rest.replace(FILLER, "").replace(/[^a-z0-9]/gi, "") === "" && (days.size > 0 || times.length > 0 || half !== null);
  let day = days.size === 1 ? [...days][0]! : null;
  const unnamed = midnight && days.size === 0;
  if (midnight && days.size < 2) {
    const today = getZonedParts(now, timeZone);
    day = nextDay(day ?? ymd(today.year, today.month, today.day));
  }
  return { day, hour, minute: time?.minute ?? 0, half, rest, only, midnight: unnamed };
}

const POLITE = "(?:(?:hey|ok|okay|so|and|also)\\b[,.]?\\s*)*(?:butler\\b[,.]?\\s*)?(?:(?:can|could|will|would) you\\s+)?(?:please\\s+)?";
const ADD = new RegExp(`^${POLITE}(?:remind me(?!\\s+(?:what|when|which|who|how|where|whether|if)\\b)|(?:add|create|set|make)(?: me)?(?: a| an)?(?: new)? (?:task|reminder))\\b`, "i");
const ADD_TO_LIST = new RegExp(`^${POLITE}add\\s+(.+?)\\s+to my (?:tasks?|task list|to[- ]?do list)\\b`, "i");
const UNDO = /^(?:(?:ok|okay|no|please|actually) )*(?:undo(?: (?:that|it|the last (?:one|task|reminder)))?|(?:remove|delete|cancel) (?:that|it|the (?:last )?(?:task|reminder)))(?: please)?$/;
const CHANGE = /^(?:(?:ok|okay|no|actually|sorry|please)\b[,.]?\s*)*(?:(?:change|move|set) (?:it|that|the (?:time|day|date|reminder|task))(?: to)?|make (?:it|that))\s+(.+?)[.!?]*$/i;

function titleFrom(text: string): string {
  const title = text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/^[\s,.:;-]*(?:(?:to|about|of|for|called|that)\b|:)?[\s,.:;-]*/i, "")
    .replace(/^the\s+/i, "")
    .replace(/[\s,.!?;:-]+$/, "")
    .slice(0, 200);
  return title.charAt(0).toUpperCase() + title.slice(1);
}

const REMIND_ME = /\bremind me\b(?!\s+(?:what|when|which|who|how|where|whether|if)\b)/i;
const QUESTION = /^(?:what|when|which|who|how|where|why|did|do|does|will|is|are|can|could|would)\b/i;
const NEGATED = /\b(?:don't|do not|never|no need to|stop)\s*$/i;
/** What ties a deadline to its date, left behind once the date is gone. */
const LINK = /[\s,.;:-]*(?:\b(?:and|so|is|are|on|due|by|before|that|it's)\b[\s,.;:-]*)*$/i;
const MARKED = /\b(?:due(?:\s+on)?|by|before|is(?:\s+due)?(?:\s+on)?)\s+$/i;
const RIGHT_AFTER = /^\s*(?:(?:(?:at|on|in|this)\b|\d{1,2}(?:[:.]\d{2})?(?:\s*[ap]\.?m\.?)?)\s*)*$/i;
const INSTEAD = /^(?:(?:ok|okay|no|actually|sorry|please)\b[,.]?\s*)*(?:remind me\s+(.+?)\s+instead|(?:change|move|set) the reminder(?: to)?\s+(.+?))[.!?]*$/i;

const noWhen = (when: When) => !when.day && when.hour === null && !when.half;

/** The deadline clause of "the demo is on Sunday, remind me on Saturday". */
function deadline(when: When, timeZone: string): { due: Date | null; problem?: string } {
  if (when.hour !== null && !when.half) return { due: null, problem: `Say it again with am or pm: is that ${when.hour} in the morning or in the evening?` };
  const [y, m, d] = when.day!.split("-").map(Number);
  // No time given means by the end of that day, as elsewhere in Talorys.
  return { due: zonedTimeToUtc(y!, m!, d!, when.hour ?? 23, when.hour === null ? 59 : when.minute, timeZone) };
}

function added(as: Kind, title: string, heard: When, due: Date | null = null, problem?: string): Add {
  const { day, hour, minute, half } = heard;
  const when = { day, hour, minute, half };
  return { kind: "add", as, title: title || (noWhen(when) ? "" : "Reminder"), when, due, ...(problem ? { problem } : {}) };
}

/** What follows "remind me", when nothing about a deadline came before it. */
function afterRemindMe(after: string, now: Date, timeZone: string): Add {
  const days = findDays(after, now, timeZone).sort((a, b) => a.index - b.index);
  const marked = days.map((d) => MARKED.test(after.slice(0, d.index)));
  const [first, second] = days;

  if (first && second && days.length === 2 && !/\bor\b/i.test(after.slice(first.index, second.index))) {
    // The reminder's day is the one said straight after "remind me"; else the one not called a deadline.
    let remind = days.findIndex((d, i) => !marked[i] && RIGHT_AFTER.test(after.slice(0, d.index)));
    if (remind < 0 && marked[0] !== marked[1]) remind = marked[0] ? 1 : 0;
    if (remind < 0) return added("at", titleFrom(readWhen(after, now, timeZone).rest), { day: null, hour: null, minute: 0, half: null }, null, "Which day should I remind you?");
    const cut = after.slice(0, second.index).replace(/\b(?:due(?:\s+on)?|on|by|before)\s+$/i, "").length;
    const parts = [after.slice(0, cut), after.slice(cut)].map((part) => readWhen(part, now, timeZone));
    const said = parts[remind]!;
    const { due, problem } = deadline(parts[1 - remind]!, timeZone);
    const title = titleFrom(parts.map((p) => p.rest).join(" ").replace(LINK, ""));
    return added("own", title, said, due, problem);
  }

  const heard = readWhen(after, now, timeZone);
  // "Remind me to hand in the report by Friday" names a deadline, not the time of the reminder.
  if (days.length === 1 && marked[0]) return added("rule", titleFrom(heard.rest), heard);
  return added("at", titleFrom(heard.rest), heard);
}

/** "Remind me" with something said before it, or null if that is not what this is. */
function remindClause(text: string, now: Date, timeZone: string): Add | null {
  const found = REMIND_ME.exec(text);
  if (!found) return null;
  const before = text
    .slice(0, found.index)
    .replace(new RegExp(`^${POLITE}`, "i"), "")
    .replace(/^(?:add|create|set|make)(?: me)?(?: a| an)?(?: new)? (?:task|reminder)\b(?:\s+(?:to|for|that|called)\b)?[\s:,]*/i, "")
    .trim();
  const after = text.slice(found.index + found[0].length);
  if (!before.replace(/\W/g, "")) return afterRemindMe(after, now, timeZone);
  if (QUESTION.test(before) || NEGATED.test(before) || /\b(?:to|can you|could you|will you)$/i.test(before)) return null;

  const first = readWhen(before, now, timeZone);
  if (!first.day && !/(?:[,.;:]|\b(?:and|so))$/i.test(before)) return null;
  const then = readWhen(after, now, timeZone);
  const title = titleFrom(first.rest.replace(LINK, "")) || titleFrom(then.rest);
  if (!first.day) return added("at", title, then);
  const { due, problem } = deadline(first, timeZone);
  return added("own", title, then, due, problem);
}

export function readCommand(heard: string, now: Date, timeZone: string): Command | null {
  const text = heard
    .trim()
    .replace(/’/g, "'")
    .replace(/\b(?:the\s+)?day after tomorrow\b/gi, "in 2 days");
  const plain = text.toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();
  if (UNDO.test(plain)) return { kind: "undo" };
  const instead = INSTEAD.exec(text);
  const moved = instead?.[1] ?? instead?.[2];
  if (moved && readWhen(moved, now, timeZone, { bare: true }).only) return { kind: "remind", rest: moved };
  const change = CHANGE.exec(text);
  if (change) return { kind: "change", rest: change[1]! };

  const listed = ADD_TO_LIST.exec(text);
  if (!listed) {
    const reminder = remindClause(text, now, timeZone);
    if (reminder) return reminder;
    if (!ADD.test(text)) return null;
  }
  const said = readWhen(text, now, timeZone);
  // The day and time are gone from `rest`; what remains after the command is the title.
  const title = listed ? `${ADD_TO_LIST.exec(said.rest)?.[1] ?? listed[1]}` : said.rest.replace(ADD, "");
  // Asking for a reminder names its time; adding a task names its deadline.
  const as = !listed && /\breminder\b/i.test(ADD.exec(text)![0]) ? "at" : "rule";
  return added(as, titleFrom(title), said);
}
