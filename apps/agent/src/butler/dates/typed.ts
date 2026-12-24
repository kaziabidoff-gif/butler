/** A task typed into the app as "remind me ...". The words are the owner's own. */
import { TASK_PRIORITIES } from "@talorys/shared";
import { z } from "zod";
import { ValidationError } from "../../api/errors";
import type { Services } from "../../services/container";
import { humanize } from "../ask/style";
import { readCommand } from "../voice/command";
import { remindFor } from "./apply";
import { settle, whenText } from "./remind";

export const typedSchema = z.object({
  title: z.string().min(1).max(300),
  priority: z.enum(TASK_PRIORITIES).optional(),
  project_id: z.string().max(100).nullable().optional(),
  /** The day chosen beside the box, used when the words name none. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  due_at: z.string().max(40).nullable().optional(),
});

export async function typedTask(s: Services, input: z.infer<typeof typedSchema>, now = new Date()) {
  const { title, priority, project_id, day, due_at } = input;
  const timeZone = s.settings.get().timezone;
  const said = readCommand(title, now, timeZone);
  // Not asking for a reminder after all: an ordinary task.
  if (said?.kind !== "add") return { task: s.tasks.create({ title, priority, project_id, due_at }) };
  if (said.problem) throw new ValidationError(said.problem);

  const found = settle({ ...said.when, day: said.when.day ?? day ?? null }, now, timeZone);
  if ("ask" in found) throw new ValidationError(found.ask);
  const due = said.due ?? found.at;
  const task = s.tasks.create({ title: said.title || "Reminder", priority, project_id, due_at: due.toISOString() });
  // "By Friday" is a deadline, so its reminder follows the deadline rule.
  const reminder = await remindFor(s, task, due, now, said.as === "rule" ? undefined : found.at);
  const after = reminder ? `I'll remind you ${whenText(reminder, timeZone)}.` : "No reminder could be set.";
  return { task, say: humanize(`${task.title}. ${after}`, now, timeZone) };
}
