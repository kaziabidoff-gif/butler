/**
 * What the owner asked for, read from their spoken words by fixed rules and no model: add a
 * reminder, undo it, or change its time. Whatever was not clearly said is left empty.
 */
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
export type Command = { kind: "add"; title: string; when: When } | { kind: "undo" } | { kind: "change"; rest: string };

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const CONNECTOR = "(?:\\b(?:on|at|by|before|due|for)\\s+)?";
const NOON = /\b(?:at\s+)?(?:noon|midday)\b/gi;
/** Times that are not read: better to ask than to get them wrong. */
const UNCLEAR = /\b(?:at\s+)?(?:midnight|half past \w+|(?:a )?quarter (?:past|to) \w+)\b/gi;
/** "Next week" names no day, and "in 2 hours" is not read, so neither stays in the title. */
const VAGUE = /\b(?:in (?:an?|half an|\d+) (?:minute|hour)s?|next (?:week|month)|(?:this|next) weekend)\b/gi;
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
}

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
  const days = new Set(found.map((d) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`));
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
  return { day: days.size === 1 ? [...days][0]! : null, hour, minute: time?.minute ?? 0, half, rest, only };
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

export function readCommand(heard: string, now: Date, timeZone: string): Command | null {
  const text = heard.trim().replace(/’/g, "'");
  const plain = text.toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();
  if (UNDO.test(plain)) return { kind: "undo" };
  const change = CHANGE.exec(text);
  if (change) return { kind: "change", rest: change[1]! };

  const listed = ADD_TO_LIST.exec(text);
  if (!listed && !ADD.test(text)) return null;
  const { rest, only: _, ...when } = readWhen(text, now, timeZone);
  // The day and time are gone from `rest`; what remains after the command is the title.
  const title = listed ? `${ADD_TO_LIST.exec(rest)?.[1] ?? listed[1]}` : rest.replace(ADD, "");
  return { kind: "add", title: titleFrom(title), when };
}
