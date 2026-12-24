import type { TaskPriority } from "@talorys/shared";

interface Quick {
  title: string;
  priority: TaskPriority;
  due_at: string | null;
  project_id: string | null | undefined;
}

/** Where the task box sends what was typed. "Remind me ..." is read by Butler, which says back when. */
export function quickAdd(task: Quick, timeZone: string): { path: string; body: Quick & { day?: string | null } } {
  if (!/\bremind me\b/i.test(task.title)) return { path: "/tasks", body: task };
  // en-CA writes a date as YYYY-MM-DD.
  const day = task.due_at ? new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(task.due_at)) : null;
  return { path: "/butler/typed", body: { ...task, day } };
}
