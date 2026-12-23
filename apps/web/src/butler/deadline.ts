import type { Task } from "@talorys/shared";
import { formatDue } from "../lib/utils";

export function nextDeadline(tasks: readonly Task[], now: number): Task | null {
  let next: Task | null = null;
  for (const task of tasks) {
    if (!task.due_at || task.status === "done" || Date.parse(task.due_at) < now) continue;
    if (!next?.due_at || Date.parse(task.due_at) < Date.parse(next.due_at)) next = task;
  }
  return next;
}

/** "Tomorrow, 23:59" for the two nearest days, the usual date after that. */
export function deadlineLabel(iso: string, now: number, timeZone: string, locale: string): string {
  const day = (at: number) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at));
  const ahead = Math.round((day(Date.parse(iso)) - day(now)) / 86_400_000);
  if (ahead !== 0 && ahead !== 1) return formatDue(iso, timeZone, locale);
  const name = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(ahead, "day");
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return `${name.charAt(0).toLocaleUpperCase(locale)}${name.slice(1)}, ${time}`;
}
