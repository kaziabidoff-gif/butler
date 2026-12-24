/**
 * The one thing the star may change: a task with a reminder, and undo or correct the task it
 * just added. Only the words heard from the owner reach this, and no model takes part.
 */
import { getZonedParts, zonedTimeToUtc } from "@talorys/shared";
import type { Services } from "../../services/container";
import { forgetReminder, remindFor } from "../dates/apply";
import { inHalf, readCommand, readWhen, type When } from "./command";
import type { VoiceTasks } from "./conversation";

const MAX_NEW = 10;
const NOTHING_ADDED = "I haven't added anything in this conversation.";

export interface Change {
  change: "added" | "changed" | "removed";
  title: string;
  when?: string;
}
export interface Reply {
  say: string;
  task?: Change;
}

const format = (date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(date);
const dayOf = (date: Date, timeZone: string) => format(date, timeZone, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
const timeOf = (date: Date, timeZone: string) => format(date, timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const whenText = (date: Date, timeZone: string) => `${dayOf(date, timeZone)} at ${timeOf(date, timeZone)}`;

const dueDate = (when: When, timeZone: string): Date => {
  const [y, m, d] = when.day!.split("-").map(Number);
  return zonedTimeToUtc(y!, m!, d!, when.hour!, when.minute, timeZone);
};

/** The one short question for what is still missing, or null when nothing is. */
function question(when: When, timeZone: string): string | null {
  if (!when.day) return when.hour === null ? "Which day and time?" : "Which day?";
  if (when.hour === null) return `What time on ${format(dueDate({ ...when, hour: 12 }, timeZone), timeZone, { weekday: "long" })}?`;
  if (!when.half) return when.hour === 12 ? "12 noon, or another time?" : `${when.hour} in the morning or in the evening?`;
  return null;
}

/** Saves the task once it is complete, or asks for the rest. */
async function save(s: Services, state: VoiceTasks, title: string, when: When, taskId: string | null, now: Date): Promise<Reply> {
  const timeZone = s.settings.get().timezone;
  const ask = question(when, timeZone);
  if (ask) {
    state.pending = { ...when, title, taskId };
    return { say: ask };
  }
  const due = dueDate(when, timeZone);
  if (due <= now) {
    state.pending = { day: null, hour: null, minute: 0, half: null, title, taskId };
    return { say: "That time has passed. Which day and time?" };
  }
  state.pending = null;
  const iso = due.toISOString();
  const said = `${title}, ${whenText(due, timeZone)}`;

  const same = s.tasks.list({ status: "open", limit: 500 }).find((t) => t.id !== taskId && t.due_at === iso && t.title.toLowerCase() === title.toLowerCase());
  if (same) return { say: `You already have that: ${said}. Nothing added.` };
  if (!taskId && state.made >= MAX_NEW) return { say: `That's ${MAX_NEW} new tasks in this conversation. Start another to add more.` };

  const task = taskId ? s.tasks.update(taskId, { due_at: iso }) : s.tasks.create({ title, due_at: iso });
  if (!taskId) state.made++;
  state.last = { id: task.id, title: task.title, due: iso };
  const reminder = await remindFor(s, task, due, now);
  const after = reminder ? `I'll remind you ${whenText(reminder, timeZone)}.` : "No reminder, as the reminder times have already passed.";
  return {
    say: `${taskId ? "Changed" : "Added"}: ${said}. ${after}`,
    task: { change: taskId ? "changed" : "added", title: task.title, when: whenText(due, timeZone) },
  };
}

/** Takes back the task just added, with its reminder. Returns its title, or null if there is none. */
export async function undo(s: Services, state: VoiceTasks): Promise<string | null> {
  const last = state.last;
  state.pending = null;
  if (!last) return null;
  state.last = null;
  await forgetReminder(s, last.id);
  if (s.tasks.get(last.id)) s.tasks.delete(last.id);
  return last.title;
}

/** What to say if these words were about adding, undoing or correcting; null if they were not. */
export async function handleTaskWords(s: Services, state: VoiceTasks, heard: string, now = new Date()): Promise<Reply | null> {
  const timeZone = s.settings.get().timezone;
  const command = readCommand(heard, now, timeZone);
  const pending = state.pending;

  if (command?.kind === "add") {
    if (!command.title) return { say: "Say what to remind you of, with the day and time." };
    return save(s, state, command.title, command.when, null, now);
  }

  if (pending) {
    if (command?.kind === "undo" || /^\W*(?:never ?mind|cancel|forget (?:it|that))\W*$/i.test(heard)) {
      state.pending = null;
      return { say: "All right, nothing saved." };
    }
    const answer = readWhen(command?.kind === "change" ? command.rest : heard, now, timeZone, { bare: true });
    // Anything else is a new question, and the old one is dropped.
    if (!answer.only) {
      state.pending = null;
    } else {
      const when: When = { day: answer.day ?? pending.day, hour: pending.hour, minute: pending.minute, half: pending.half };
      if (answer.hour !== null) {
        Object.assign(when, { hour: answer.hour, minute: answer.minute, half: answer.half });
        if (!answer.half && pending.hour === null && pending.half) Object.assign(when, { hour: inHalf(answer.hour, pending.half), half: pending.half });
      } else if (answer.half) {
        when.half = answer.half;
        if (when.hour !== null) when.hour = inHalf(when.hour, answer.half);
      }
      return save(s, state, pending.title, when, pending.taskId, now);
    }
  }

  if (command?.kind === "undo") {
    const title = await undo(s, state);
    return title ? { say: `Removed: ${title}.`, task: { change: "removed", title } } : { say: NOTHING_ADDED };
  }

  if (command?.kind === "change") {
    const last = state.last;
    if (!last || !s.tasks.get(last.id)) return { say: NOTHING_ADDED };
    const answer = readWhen(command.rest, now, timeZone, { bare: true });
    if (!answer.only) return { say: "I can change its day or time, or undo it." };
    const was = getZonedParts(new Date(last.due), timeZone);
    const half = was.hour < 12 ? "am" : "pm";
    const when: When = { day: answer.day ?? `${was.year}-${String(was.month).padStart(2, "0")}-${String(was.day).padStart(2, "0")}`, hour: was.hour, minute: was.minute, half };
    if (answer.hour !== null) {
      // "Change it to 11" keeps the morning or evening it already had.
      Object.assign(when, { hour: answer.half ? answer.hour : inHalf(answer.hour, half), minute: answer.minute, half: answer.half ?? half });
      if (!answer.half && answer.hour > 12) when.hour = answer.hour;
    } else if (answer.half) {
      Object.assign(when, { hour: inHalf(was.hour, answer.half), half: answer.half });
    }
    return save(s, state, last.title, when, last.id, now);
  }

  return null;
}
