/** Answers that need no model: the same question and tasks always give the same words. */
import { getZonedParts, zonedTimeToUtc } from "@talorys/shared";

export interface AskTask {
  title: string;
  due_at: string | null;
}

/** Few enough to listen to. */
export const MAX_READ = 3;

const ASK = "(?:(?:what|what's|whats|what is|what are|which tasks are|what tasks are|is anything|is there anything|anything|do i have anything|what do i have|what have i got|what do i have to do|what is on|what's on|am i) )?";
const MINE = "(?:(?:is |are )?(?:my )?(?:(?:tasks?|deadlines?) )?)";
/** The whole question must match, so "how long will today's report take" goes to the model. */
const DAY_QUESTION = new RegExp(`^${ASK}${MINE}(?:(?:is |are )?due )?(?:for )?(today|tomorrow|this week)$`);
const OVERDUE_QUESTION = new RegExp(`^${ASK}${MINE}(?:is |are )?overdue(?: tasks?)?$`);

const POLITE = /^(?:(?:hey|ok|okay) butler |butler |please |can you |could you |will you |would you |i want to |i need to |i'd like to )+/;
/** How a follow-up starts and ends: "and what about tomorrow then?" asks about tomorrow. */
const LEADING = /^(?:(?:and|also|so|ok|okay|then|what about|how about) )+/;
const TRAILING = /(?: (?:then|too|please))+$/;
const CHANGE = /^(?:add|create|remind|delete|remove|cancel|change|move|update|mark|complete|finish|set|reschedule|save|note|remember|rename|postpone|snooze|schedule|make|put)\b/;

const normalize = (text: string) =>
  text.toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

export function asksToChange(question: string): boolean {
  return CHANGE.test(normalize(question).replace(LEADING, "").replace(POLITE, ""));
}

export function spokenTitle(title: string): string {
  const flat = title.replace(/\s+/g, " ").trim().replace(/[.!?;:,]+$/, "");
  return flat.length > 60 ? `${flat.slice(0, 57).trimEnd()} and so on` : flat;
}

const count = (n: number) => (n === 1 ? "One thing" : `${n} things`);

/** With `onRest` the answer ends "Want the rest?" and the rest is handed over to be read later. */
export function answerDateQuestion(
  question: string,
  tasks: readonly AskTask[],
  now: Date,
  timeZone: string,
  onRest?: (rest: string[]) => void,
): string | null {
  const q = normalize(question).replace(LEADING, "").replace(TRAILING, "");
  const span = DAY_QUESTION.exec(q)?.[1];
  if (!span && !OVERDUE_QUESTION.test(q)) return null;

  const today = getZonedParts(now, timeZone);
  /** Local midnight that starts the day `n` days from today. */
  const dayStart = (n: number) => {
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + n));
    return zonedTimeToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, timeZone);
  };
  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(date);
  const isToday = (date: Date) => date >= dayStart(0) && date < dayStart(1);
  /** 23:59 means the note named no time, so none is read. */
  const time = (date: Date) => {
    const t = format(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    return t === "23:59" ? "" : ` at ${t}`;
  };

  const dated = tasks
    .flatMap((t) => (t.due_at ? [{ title: spokenTitle(t.title), due: new Date(t.due_at) }] : []))
    .sort((a, b) => a.due.getTime() - b.due.getTime());
  const overdue = dated.filter((t) => t.due < now);

  const list = (heading: string, items: typeof dated, describe: (t: (typeof dated)[number]) => string) => {
    const all = items.map(describe);
    const read = all.slice(0, MAX_READ);
    const more = all.length - read.length;
    if (more > 0 && !onRest) read.push(`and ${more} more`);
    const said = `${count(items.length)} ${heading}: ${read.join("; ")}.`;
    if (more <= 0 || !onRest) return said;
    onRest(all.slice(MAX_READ));
    return `${said} Want the rest?`;
  };
  const alsoOverdue = overdue.length ? ` Also ${overdue.length === 1 ? "one is" : `${overdue.length} are`} overdue.` : "";

  if (!span) {
    if (!overdue.length) return "Nothing's overdue.";
    return list("overdue", overdue, (t) => {
      const day = isToday(t.due) ? "today" : format(t.due, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
      return `${t.title}, since ${day}${time(t.due)}`;
    });
  }

  const [from, to, label] =
    span === "today" ? [0, 1, "today"] : span === "tomorrow" ? [1, 2, "tomorrow"] : [0, 7, "this week"];
  const items = dated.filter((t) => t.due >= now && t.due >= dayStart(from as number) && t.due < dayStart(to as number));
  const main = items.length
    ? list(label as string, items, (t) => {
        if (span !== "this week") return `${t.title}${time(t.due)}`;
        const day = isToday(t.due) ? "today" : format(t.due, { weekday: "long" });
        return `${t.title}, ${day}${time(t.due)}`;
      })
    : `Nothing ${label}.`;
  return span === "tomorrow" ? main : `${main}${alsoOverdue}`;
}
