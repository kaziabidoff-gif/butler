/**
 * How Butler talks: the answer first, the owner's title only when these rules allow it, a
 * greeting once, confirmations that vary, and times said the way people say them. Code decides,
 * not the model. All that is kept is when it last spoke and two counters, never words.
 */
import { getZonedParts, OWNER_TITLE, zonedTimeToUtc } from "@talorys/shared";
import type { Services } from "../../services/container";
import { createSentences } from "../voice/sentences";

export const OPENINGS = ["Done.", "Of course.", "Certainly.", "As you wish."];
export const goodbye = `Goodbye, ${OWNER_TITLE}.`;

const RETURN_MS = 10 * 60_000;
/** Outside greetings, goodbyes and urgent things: at most once in this many answers. */
const EVERY = 5;
const STATE = "butler.voice.style";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function greeting(now: Date, timeZone: string): string {
  const { hour } = getZonedParts(now, timeZone);
  const part = hour >= 4 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : "evening";
  return `Good ${part}, ${OWNER_TITLE}.`;
}

/** 12-hour, with morning or evening only where it could be mistaken. */
function clock(hour: number, minute: number, tonight = false): string {
  if (!minute && hour === 12) return "noon";
  if (!minute && hour === 0) return "midnight";
  const time = `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}`;
  if (tonight) return time;
  return hour < 9 ? `${time} in the morning` : hour >= 18 ? `${time} in the evening` : time;
}

/** The written dates and times in a sentence, as they are said on this day. */
export function humanize(text: string, now: Date, timeZone: string): string {
  const today = getZonedParts(now, timeZone);
  const start = Date.UTC(today.year, today.month - 1, today.day);

  const on = (year: number, month: number, day: number, hour?: string, minute?: string): string => {
    const date = Date.UTC(year, month - 1, day);
    const away = Math.round((date - start) / 86_400_000);
    const h = hour === undefined ? null : Number(hour);
    const tonight = away === 0 && h !== null && h >= 18;
    const weekday = WEEKDAYS[new Date(date).getUTCDay()]!;
    const name =
      away === 0 ? (tonight ? "tonight" : "today")
      : away === 1 ? "tomorrow"
      : away === -1 ? "yesterday"
      : away > 1 && away < 7 ? weekday
      : away < -1 && away > -7 ? `last ${weekday}`
      : `${day} ${MONTHS[month - 1]}${year === today.year || Math.abs(away) < 180 ? "" : ` ${year}`}`;
    return h === null ? name : `${name} at ${clock(h, Number(minute), tonight)}`;
  };

  const written = new RegExp(`\\b(?:(?:${WEEKDAYS.join("|")}),? )?(\\d{1,2}) (${MONTHS.join("|")})(?: (\\d{4}))?(?: at (\\d{1,2}):(\\d{2}))?`, "g");
  return text
    .replace(/\b(\d{4})-(\d{2})-(\d{2})(?:(?:[ T]| at )(\d{2}):(\d{2})(?::\d{2})?)?/g, (_, y, m, d, h, min) => on(Number(y), Number(m), Number(d), h, min))
    .replace(written, (_, d, monthName, y, h, min) => {
      const month = MONTHS.indexOf(monthName) + 1;
      // With no year, the nearest one.
      const guess = zonedTimeToUtc(today.year, month, Number(d), 12, 0, timeZone).getTime() - now.getTime();
      const year = y ? Number(y) : today.year + (guess < -183 * 86_400_000 ? 1 : guess > 183 * 86_400_000 ? -1 : 0);
      return on(year, month, Number(d), h, min);
    })
    .replace(/\btoday at (1[89]|2[0-3]):([0-5]\d)\b/g, (_, h, min) => `tonight at ${clock(Number(h), Number(min), true)}`)
    // Two digits for the hour, as code writes it, so what was just said is left alone.
    .replace(/\b([01]\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m)/gi, (_, h, min) => clock(Number(h), Number(min)));
}

interface Style {
  at: number;
  /** Answers since the title was last used. */
  since: number;
  /** The last confirmation used. */
  opening: number;
}

export type Kind = "answer" | "confirm" | "plain";
export interface Line {
  /** What the screen shows: dates and times exact. */
  text: string;
  /** What the voice says, when that differs. */
  spoken?: string;
}

/** Errors, and questions back about what is missing, stay plain. */
export const isPlain = (text: string) =>
  /^(?:I can't|I couldn't|I don't|You've reached|You've had|Today's free|General questions are|That's \d|That time|Say what|Something went)/.test(text);

const hasTitle = (text: string) => text.includes(OWNER_TITLE);
const overdue = (text: string) => /\boverdue\b/i.test(text) && !/\bnothing(?:'s| is)? overdue\b/i.test(text);

/** The title at the end of the first sentence. */
function withTitle(text: string): string {
  const sentences = createSentences();
  const [first, ...rest] = [...sentences.push(`${text} `), sentences.rest()].filter(Boolean);
  if (!first) return text;
  return [first.replace(/([.!?]?)$/, (_, end: string) => `, ${OWNER_TITLE}${end || "."}`), ...rest].join(" ");
}

/** One answer's worth of manners. Call `done` once it has been said. */
export function voicing(s: Services, question: string, now = new Date()) {
  const state = s.settings.getJson<Style>(STATE);
  const fresh = !state || now.getTime() - state.at > RETURN_MS;
  const since = state?.since ?? 0;
  const mayUseTitle = !fresh && since >= EVERY - 1;
  const urgent = /\burgent\b/i.test(question);
  let opening = state?.opening ?? -1;
  let used = false;
  let lines = 0;

  return {
    /** Whether this answer may use the title of its own accord. */
    mayUseTitle,
    line(body: string, kind: Kind): Line {
      let text = body;
      const first = lines++ === 0;
      if (kind !== "plain") {
        const greet = first && fresh;
        const pressing = overdue(body);
        if (!greet && !used && !hasTitle(text) && (pressing || (first && (mayUseTitle || urgent)))) text = withTitle(text);
        // After the title, so it lands on the news and not on "Done."
        if (first && kind === "confirm") {
          opening = (opening + 1) % OPENINGS.length;
          text = `${OPENINGS[opening]} ${text}`;
        }
        if (greet) text = `${greeting(now, s.settings.get().timezone)} ${text}`;
      }
      used ||= hasTitle(text);
      const spoken = humanize(text, now, s.settings.get().timezone);
      return spoken === text ? { text } : { text, spoken };
    },
    done() {
      if (lines) s.settings.setJson(STATE, { at: now.getTime(), since: used ? 0 : since + 1, opening } satisfies Style);
    },
  };
}
