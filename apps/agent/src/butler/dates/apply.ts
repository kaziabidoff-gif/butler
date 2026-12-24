/**
 * Dates the tasks that dictated notes have just created, and adds their reminders.
 * These are internal writes from the owner's own words; nothing leaves the account
 * except the owner's own push.
 */
import type { Task, TalorysEvent } from "@talorys/shared";
import type { Services } from "../../services/container";
import { toLocalMinute } from "../../services/time";
import { humanize } from "../ask/style";
import { type Add, readCommand } from "../voice/command";
import { parseDue } from "./parse";
import { settle, whenText } from "./remind";
import { confirmationText, describeWhen, reminderTime } from "./reminder";

const EVENT_TYPE = "capture.note";
/** Older notes are left alone, so a first deployment does not date the whole history. */
const MAX_AGE_MS = 24 * 3_600_000;

/** One row per dated event. The primary key is what stops a second reminder. */
function ensureTable(s: Services): void {
  s.db.run(
    `CREATE TABLE IF NOT EXISTS butler_event_dates (
       event_id TEXT PRIMARY KEY,
       task_id TEXT NOT NULL,
       automation_id TEXT,
       created_at TEXT NOT NULL
     )`,
  );
}

export async function applySpokenDates(s: Services, now = new Date()): Promise<void> {
  ensureTable(s);
  const { events } = s.eventsRepo.list({ event_type: EVENT_TYPE, limit: 100 });
  for (const event of events) {
    if (event.is_imported || now.getTime() - Date.parse(event.received_at) > MAX_AGE_MS) continue;
    try {
      await dateOne(s, event, now);
    } catch (error) {
      // One bad note must not stop the others. Log the id only, never the text.
      console.error("butler.dates.failed", event.id, error instanceof Error ? error.name : "unknown");
    }
  }
}

function createdTask(s: Services, eventId: string): Task | null {
  const run = s.eventActionRunsRepo
    .listInternalForEvent(eventId)
    .find((r) => r.action_type === "create_task" && r.status === "succeeded" && r.target_entity_id);
  return run ? s.tasks.get(run.target_entity_id!) : null;
}

async function dateOne(
  s: Services,
  event: Pick<TalorysEvent, "id" | "title" | "received_at">,
  now: Date,
): Promise<void> {
  if (s.db.one(`SELECT 1 AS x FROM butler_event_dates WHERE event_id = ?`, event.id)) return;
  const task = createdTask(s, event.id);
  if (!task || task.status === "done" || task.due_at) return;

  const timeZone = s.settings.get().timezone;
  const said = readCommand(event.title, new Date(event.received_at), timeZone);
  // "Remind me" names when to be reminded. A note that only names a deadline goes on below.
  if (said?.kind === "add" && said.as !== "rule" && (said.problem || said.due || said.when.day || said.when.hour !== null || said.when.half)) {
    await remindFromNote(s, event.id, task, said, now);
    return;
  }

  // Relative to when the note was spoken, not to when it is processed.
  const due = parseDue(event.title, new Date(event.received_at), timeZone);
  if (!due) return;

  // Claim before the first await, so an overlapping run cannot add a second reminder.
  s.db.transaction(() => {
    s.db.run(
      `INSERT INTO butler_event_dates (event_id, task_id, created_at) VALUES (?, ?, ?)`,
      event.id,
      task.id,
      now.toISOString(),
    );
    s.tasks.update(task.id, { due_at: due.toISOString() });
  });

  const { reminder, failure } = await remind(s, event.id, event.title, due, now);
  s.notifications.create({ title: "Deadline set", body: confirmationText(event.title, due, reminder, now, timeZone, failure) });
}

/** "Remind me ..." in a note: the time said, or the question for what is missing. */
async function remindFromNote(s: Services, eventId: string, task: Task, said: Add, now: Date): Promise<void> {
  const timeZone = s.settings.get().timezone;
  const found = said.problem ? { ask: said.problem } : settle(said.when, now, timeZone);
  const due = said.due ?? ("at" in found ? found.at : null);
  const title = said.title || task.title;

  s.db.transaction(() => {
    s.db.run(`INSERT INTO butler_event_dates (event_id, task_id, created_at) VALUES (?, ?, ?)`, eventId, task.id, now.toISOString());
    s.tasks.update(task.id, { title, ...(due ? { due_at: due.toISOString() } : {}) });
  });

  let body = `${title}. ${"ask" in found ? `${found.ask} No reminder is set yet.` : ""}`;
  if ("at" in found) {
    // A note that was slow to arrive is reminded straight away, never in the past.
    const at = found.at > now ? found.at : new Date((Math.floor(now.getTime() / 60_000) + 1) * 60_000);
    const { reminder } = await remind(s, eventId, title, due!, now, at);
    body = reminder ? humanize(`${title}. I'll remind you ${whenText(reminder, timeZone)}.`, now, timeZone) : `${title}. The reminder could not be created.`;
  }
  s.notifications.create({ title: "Reminder", body });
}

/** Sets the reminder for a task recorded under `key`, so finishing the task also silences it. */
async function remind(s: Services, key: string, title: string, due: Date, now: Date, at?: Date): Promise<{ reminder: Date | null; failure?: string }> {
  const timeZone = s.settings.get().timezone;
  const reminder = at ?? reminderTime(due, now, timeZone);
  if (!reminder) return { reminder };
  const id = await createReminder(s, `${title} (due ${describeWhen(due, timeZone)})`, reminder, timeZone);
  if (!id) return { reminder: null, failure: "it could not be created" };
  s.db.run(`UPDATE butler_event_dates SET automation_id = ? WHERE event_id = ?`, id, key);
  return { reminder };
}

/**
 * A reminder for a task spoken to the star or typed, replacing any it already has. It comes at
 * `at` when the owner named a time, and by the deadline rule when not.
 */
export async function remindFor(s: Services, task: { id: string; title: string }, due: Date, now = new Date(), at?: Date): Promise<Date | null> {
  ensureTable(s);
  await forgetReminder(s, task.id);
  const key = `voice:${task.id}`;
  s.db.run(`INSERT INTO butler_event_dates (event_id, task_id, created_at) VALUES (?, ?, ?)`, key, task.id, now.toISOString());
  return (await remind(s, key, task.title, due, now, at)).reminder;
}

/** Removes the reminder that came with a spoken task, when the owner takes the task or time back. */
export async function forgetReminder(s: Services, taskId: string): Promise<void> {
  ensureTable(s);
  const key = `voice:${taskId}`;
  const row = s.db.one<{ automation_id: string | null }>(`SELECT automation_id FROM butler_event_dates WHERE event_id = ?`, key);
  s.db.run(`DELETE FROM butler_event_dates WHERE event_id = ?`, key);
  if (row?.automation_id && s.automations.get(row.automation_id)) await s.automations.delete(row.automation_id);
}

async function createReminder(s: Services, message: string, at: Date, timeZone: string): Promise<string | null> {
  try {
    const automation = await s.automations.create({
      name: message.slice(0, 200),
      kind: "reminder",
      message,
      schedule: { type: "once", at: toLocalMinute(at, timeZone) },
      enabled: true,
    });
    return automation.id;
  } catch (error) {
    console.error("butler.dates.reminder_failed", error instanceof Error ? error.name : "unknown");
    // The row is saved before its alarm is registered; if it exists, the upstream watcher recovers it.
    return s.automations.list().find((a) => a.message === message)?.id ?? null;
  }
}

/** True when this reminder belongs to a finished or deleted task and has been switched off instead. */
export async function silenceFinished(s: Services, automationId: string): Promise<boolean> {
  ensureTable(s);
  const row = s.db.one<{ task_id: string }>(`SELECT task_id FROM butler_event_dates WHERE automation_id = ?`, automationId);
  if (!row) return false;
  const task = s.tasks.get(row.task_id);
  if (task && task.status !== "done") return false;
  // Switched off, not deleted: deleting needs the owner's approval.
  if (s.automations.get(automationId)?.enabled) await s.automations.update(automationId, { enabled: false });
  return true;
}
