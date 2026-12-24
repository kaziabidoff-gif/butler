/**
 * The one thing the star may change: a task with a reminder, and undo or correct the task it
 * just added. Only the words heard from the owner reach this, and no model takes part.
 */
import { getZonedParts } from "@talorys/shared";
import type { Services } from "../../services/container";
import { forgetReminder, remindFor } from "../dates/apply";
import { dueText, settle, whenText } from "../dates/remind";
import { type Half, type Heard, inHalf, type Kind, nextDay, readCommand, readWhen, type When } from "./command";
import type { VoiceTasks } from "./conversation";

const MAX_NEW = 10;
const NOTHING_ADDED = "I haven't added anything in this conversation.";

export interface Change {
  change: "added" | "changed" | "removed";
  title: string;
  when?: string;
}
interface Plan {
  title: string;
  as: Kind;
  when: When;
  /** The deadline of an `own` reminder. */
  dueAt: string | null;
}
export interface Reply {
  say: string;
  task?: Change;
}

/** Saves the task once it is complete, or asks for the rest. */
async function save(s: Services, state: VoiceTasks, plan: Plan, taskId: string | null, now: Date): Promise<Reply> {
  const timeZone = s.settings.get().timezone;
  const { title, as } = plan;
  const found = settle(plan.when, now, timeZone, as === "rule");
  if ("ask" in found) {
    state.pending = { ...found.keep, title, as, dueAt: plan.dueAt, taskId };
    return { say: found.ask };
  }
  state.pending = null;
  const due = as === "own" ? new Date(plan.dueAt!) : found.at;
  const at = as === "rule" ? undefined : found.at;
  const iso = due.toISOString();
  const said = `${title}, ${whenText(due, timeZone)}`;

  const same = !taskId && s.tasks.list({ status: "open", limit: 500 }).find((t) => t.due_at === iso && t.title.toLowerCase() === title.toLowerCase());
  if (same) return { say: `You already have that: ${said}. Nothing added.` };
  if (!taskId && state.made >= MAX_NEW) return { say: `That's ${MAX_NEW} new tasks in this conversation. Start another to add more.` };

  const task = taskId ? s.tasks.update(taskId, { due_at: iso }) : s.tasks.create({ title, due_at: iso });
  if (!taskId) state.made++;
  const reminder = await remindFor(s, task, due, now, at);
  state.last = { id: task.id, title: task.title, due: iso, remind: reminder?.toISOString() ?? null, as };
  const after = reminder ? `I'll remind you ${whenText(reminder, timeZone)}.` : "No reminder, as the reminder times have already passed.";
  const lead =
    as === "rule" ? `${taskId ? "Changed" : "Added"}: ${said}.`
    : as === "own" && !taskId ? `${task.title}, due ${dueText(due, timeZone)}.`
    : `${task.title}.`;
  return {
    say: `${lead} ${after}`,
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

const dayPart = (date: Date, timeZone: string) => {
  const p = getZonedParts(date, timeZone);
  return { day: `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`, hour: p.hour, minute: p.minute, half: (p.hour < 12 ? "am" : "pm") as Half };
};

/** A new day or time laid over the one there was. "11" keeps its morning or evening. */
function moved(was: When, answer: Heard): When {
  const when: When = { ...was, day: answer.day ?? was.day };
  if (answer.midnight && was.day) when.day = nextDay(was.day);
  if (answer.hour !== null) {
    const half = answer.half ?? (answer.hour > 12 ? "pm" : was.half!);
    Object.assign(when, { hour: answer.half || answer.hour > 12 ? answer.hour : inHalf(answer.hour, half), minute: answer.minute, half });
  } else if (answer.half) {
    Object.assign(when, { hour: inHalf(was.hour!, answer.half), half: answer.half });
  }
  return when;
}

/** What to say if these words were about adding, undoing or correcting; null if they were not. */
export async function handleTaskWords(s: Services, state: VoiceTasks, heard: string, now = new Date()): Promise<Reply | null> {
  const timeZone = s.settings.get().timezone;
  const command = readCommand(heard, now, timeZone);
  const pending = state.pending;

  if (command?.kind === "add") {
    if (command.problem) {
      state.pending = null;
      return { say: command.problem };
    }
    if (!command.title) return { say: "Say what to remind you of, with the day and time." };
    return save(s, state, { title: command.title, as: command.as, when: command.when, dueAt: command.due?.toISOString() ?? null }, null, now);
  }

  if (pending) {
    if (command?.kind === "undo" || /^\W*(?:never ?mind|cancel|forget (?:it|that))\W*$/i.test(heard)) {
      state.pending = null;
      return { say: "All right, nothing saved." };
    }
    const answer = readWhen(command?.kind === "change" || command?.kind === "remind" ? command.rest : heard, now, timeZone, { bare: true });
    // Anything else is a new question, and the old one is dropped.
    if (!answer.only) {
      state.pending = null;
    } else {
      const when: When = { day: answer.day ?? pending.day, hour: pending.hour, minute: pending.minute, half: pending.half };
      if (answer.midnight && pending.day) when.day = nextDay(pending.day);
      if (answer.hour !== null) {
        Object.assign(when, { hour: answer.hour, minute: answer.minute, half: answer.half });
        if (!answer.half && pending.hour === null && pending.half) Object.assign(when, { hour: inHalf(answer.hour, pending.half), half: pending.half });
      } else if (answer.half) {
        when.half = answer.half;
        if (when.hour !== null) when.hour = inHalf(when.hour, answer.half);
      }
      return save(s, state, { title: pending.title, as: pending.as, when, dueAt: pending.dueAt }, pending.taskId, now);
    }
  }

  if (command?.kind === "undo") {
    const title = await undo(s, state);
    return title ? { say: `Removed: ${title}.`, task: { change: "removed", title } } : { say: NOTHING_ADDED };
  }

  if (command?.kind === "change" || command?.kind === "remind") {
    const last = state.last;
    if (!last || !s.tasks.get(last.id)) return { say: NOTHING_ADDED };
    const answer = readWhen(command.rest, now, timeZone, { bare: true });
    if (!answer.only) return { say: "I can change its day or time, or undo it." };

    if (command.kind === "remind") {
      // Only the reminder moves. The deadline stays where it is.
      const when = moved(dayPart(new Date(last.remind ?? last.due), timeZone), answer);
      // After a morning reminder, a bare "4" is more likely the afternoon, so ask.
      if (!answer.half && answer.hour !== null && answer.hour < 7 && when.half === "am") Object.assign(when, { hour: answer.hour, half: null });
      return save(s, state, { title: last.title, as: "own", when, dueAt: last.due }, last.id, now);
    }

    // A reminder that was given its own time keeps it when the deadline moves.
    if (last.as === "own" && last.remind) {
      const due = settle(moved(dayPart(new Date(last.due), timeZone), answer), now, timeZone, true);
      if ("ask" in due) return { say: "That time has passed. Which day and time?" };
      return save(s, state, { title: last.title, as: "own", when: dayPart(new Date(last.remind), timeZone), dueAt: due.at.toISOString() }, last.id, now);
    }
    return save(s, state, { title: last.title, as: last.as, when: moved(dayPart(new Date(last.due), timeZone), answer), dueAt: null }, last.id, now);
  }

  return null;
}
