/**
 * The evening heads-up: one push with what is still due tonight, tomorrow's tasks and anything
 * overdue. It uses the Agents
 * SDK scheduler (one alarm at a time) and no model. See docs/tasks/005-008-grey-fog.md.
 */
import { APP_NAME, computeNextRun, getZonedParts, OWNER_TITLE, zonedTimeToUtc } from "@talorys/shared";
import { z } from "zod";
import type { Services } from "../../services/container";

export const headsUpSchema = z.object({ enabled: z.boolean(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });
export type HeadsUp = z.infer<typeof headsUpSchema>;

const CONFIG = "butler.headsup";
const ALARM = "butler.headsup.schedule";
/** The day the last push was about. */
const SENT = "butler.headsup.sent";

/** Short enough to fit in a phone notification: fewer tasks are named when the lists are long. */
const MAX_NAMED = 3;
const MAX_TITLE = 24;
const MAX_BODY = 240;

export interface HeadsUpScheduler {
  schedule(at: string): Promise<string>;
  cancel(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
}

interface Alarm {
  id: string;
  at: string;
}

export const readHeadsUp = (s: Services): HeadsUp => headsUpSchema.safeParse(s.settings.getJson(CONFIG)).data ?? { enabled: true, time: "21:00" };
export const saveHeadsUp = (s: Services, config: HeadsUp) => s.settings.setJson(CONFIG, config);
export const nextHeadsUp = (s: Services): string | null => (readHeadsUp(s).enabled ? (s.settings.getJson<Alarm>(ALARM)?.at ?? null) : null);

/** Makes the one alarm match the settings. Safe to call at any time. */
export async function armHeadsUp(s: Services, scheduler: HeadsUpScheduler): Promise<void> {
  const config = readHeadsUp(s);
  const current = s.settings.getJson<Alarm>(ALARM);
  const next = config.enabled ? computeNextRun({ type: "daily", time: config.time }, s.settings.get().timezone, new Date())?.toISOString() : undefined;
  if (current && next && (await scheduler.exists(current.id))) {
    // Already right, or due now and about to run: moving it would lose this evening's push.
    if (current.at === next || Date.parse(current.at) <= Date.now()) return;
  }
  if (current) {
    s.settings.delete(ALARM);
    await scheduler.cancel(current.id);
  }
  if (next) s.settings.setJson(ALARM, { id: await scheduler.schedule(next), at: next } satisfies Alarm);
}

export async function runHeadsUp(s: Services, scheduler: HeadsUpScheduler, scheduleId: string): Promise<void> {
  const alarm = s.settings.getJson<Alarm>(ALARM);
  // An alarm that was replaced after it was set has no say.
  if (alarm?.id !== scheduleId) return;
  if (readHeadsUp(s).enabled) send(s, new Date(alarm.at));
  s.settings.delete(ALARM);
  await armHeadsUp(s, scheduler);
}

function send(s: Services, slot: Date): void {
  const timeZone = s.settings.get().timezone;
  const evening = getZonedParts(slot, timeZone);
  /** Local midnight that starts the day `n` days after the evening this was set for. */
  const dayStart = (n: number) => {
    const d = new Date(Date.UTC(evening.year, evening.month - 1, evening.day + n));
    return zonedTimeToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, timeZone);
  };
  const [from, to] = [dayStart(1), dayStart(2)];
  const day = new Date(Date.UTC(evening.year, evening.month - 1, evening.day + 1)).toISOString().slice(0, 10);
  const now = new Date();
  // After midnight "tomorrow" would be the wrong day, so a late alarm stays quiet.
  if (now >= from || s.settings.getJson<string>(SENT) === day) return;

  const dated = s.tasks
    .list({ status: "open", limit: 500 })
    .flatMap((t) => (t.due_at ? [{ title: t.title, due: new Date(t.due_at) }] : []))
    .sort((a, b) => a.due.getTime() - b.due.getTime());
  const overdue = dated.filter((t) => t.due < now);
  const tonight = dated.filter((t) => t.due >= now && t.due < from);
  const tomorrow = dated.filter((t) => t.due >= from && t.due < to);
  if (!overdue.length && !tonight.length && !tomorrow.length) return;

  const clock = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const name = (title: string) => {
    const flat = title.replace(/\s+/g, " ").trim().replace(/[.!?;:,]+$/, "");
    return flat.length > MAX_TITLE ? `${flat.slice(0, MAX_TITLE - 1).trimEnd()}…` : flat;
  };
  // 23:59 means no time was named, so none is shown.
  const timed = (t: (typeof dated)[number]) => (clock.format(t.due) === "23:59" ? name(t.title) : `${name(t.title)} at ${clock.format(t.due)}`);
  const compose = (max: number) => {
    const list = (items: typeof dated, describe: (item: (typeof dated)[number]) => string) => {
      const named = items.slice(0, max).map(describe);
      if (items.length > max) named.push(`and ${items.length - max} more`);
      return named.join("; ");
    };
    const next = `${list(tomorrow, timed) || "nothing is due"}.`;
    const first = tonight.length ? `tonight: ${list(tonight, timed)}. Tomorrow: ${next}` : `tomorrow: ${next}`;
    const late = overdue.length ? ` Overdue: ${list(overdue, (t) => name(t.title))}.` : "";
    return `${OWNER_TITLE}, ${first}${late}`;
  };
  let body = compose(MAX_NAMED);
  for (let max = MAX_NAMED - 1; max > 0 && body.length > MAX_BODY; max--) body = compose(max);

  // Saved with the notification, so a repeated alarm finds it already sent.
  s.db.transaction(() => {
    s.settings.setJson(SENT, day);
    s.notifications.create({ title: APP_NAME, body });
  });
}
