/**
 * Which part of life a task belongs to, from fixed words in its title and then its project's
 * name. No AI and nothing stored. If two areas match, or none, it has no sign.
 */
import type { Area } from "./livingStar.js";

const WORDS: Record<Area, string> = {
  study: "study exam exams lecture lectures assignment assignments homework class classes course quiz thesis semester library university reading",
  code: "code bug bugs deploy commit repo server api refactor release merge website app script",
  projects: "project projects report demo prototype milestone proposal",
  health: "doctor dentist medicine gym workout exercise hospital sleep health pharmacy checkup",
  money: "pay bill bills rent fee fees buy bank invoice salary money budget tax refund",
  people: "call meet meeting mother father mom dad friend birthday family visit",
};

const AREA_OF = new Map(Object.entries(WORDS).flatMap(([area, words]) => words.split(" ").map((word) => [word, area as Area] as const)));

function areasIn(text: string): Area[] {
  const words: string[] = text.toLowerCase().match(/[a-z]+/g) ?? [];
  return [...new Set(words.flatMap((word) => AREA_OF.get(word) ?? []))];
}

export function areaOf(title: string, project = ""): Area | null {
  const own = areasIn(title);
  const found = own.length ? own : areasIn(project);
  return found.length === 1 ? found[0]! : null;
}

/** A deadline this close is "soon". */
const SOON_MS = 48 * 60 * 60 * 1000;

interface SignTask {
  title: string;
  due_at: string | null;
  project_id: string | null;
  status: string;
}

export function needsFrom(tasks: readonly SignTask[], projects: readonly { id: string; name: string }[], now: number): Partial<Record<Area, "late" | "soon">> {
  const need: Partial<Record<Area, "late" | "soon">> = {};
  for (const task of tasks) {
    if (task.status === "done" || !task.due_at) continue;
    const left = Date.parse(task.due_at) - now;
    if (!(left < SOON_MS)) continue;
    const area = areaOf(task.title, projects.find((p) => p.id === task.project_id)?.name);
    if (area && need[area] !== "late") need[area] = left < 0 ? "late" : "soon";
  }
  return need;
}
