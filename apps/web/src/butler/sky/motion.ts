/** How pages move: the numbers from the approved design, kept apart from React so they can be tested. */
export const TAB_PATHS = ["/today", "/tasks", "/chat", "/more"] as const;
const DEEP_PATHS = ["/projects", "/notes", "/memory", "/automations", "/events", "/settings"];

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

export function tabOf(path: string): number | null {
  const at = TAB_PATHS.findIndex((root) => under(path, root));
  return at < 0 ? null : at;
}

export const isDeep = (path: string): boolean => DEEP_PATHS.some((root) => under(path, root));

/** A page `d` screens away from where it rests. At rest it has no style, so nothing is transformed. */
export function pageStyle(d: number): { transform: string; opacity: string } {
  if (!d) return { transform: "", opacity: "" };
  const round = (n: number) => String(Math.round(n * 1000) / 1000);
  return {
    transform: `translate3d(${round(d * 300)}px,0,0) scale(${round(1 - Math.abs(d) * 0.07)})`,
    opacity: round(Math.max(0, 1 - Math.abs(d) * 1.7)),
  };
}

export function spring(at: { pos: number; vel: number }, goal: number, dt: number): { pos: number; vel: number } {
  let { pos, vel } = at;
  const step = Math.min(0.034, dt) / 4;
  for (let i = 0; i < 4; i++) {
    vel += ((goal - pos) * 150 - vel * 19) * step;
    pos += vel * step;
  }
  return Math.abs(goal - pos) < 0.0012 && Math.abs(vel) < 0.006 ? { pos: goal, vel: 0 } : { pos, vel };
}

/** Swipes that begin this close to an edge belong to the phone's back gesture. */
const EDGE = 30;

export const mayStartSwipe = (start: { x: number; width: number; pointerType: string }): boolean =>
  start.pointerType === "touch" && start.x > EDGE && start.x < start.width - EDGE;

export function axisOf(dx: number, dy: number): "swipe" | "scroll" | "undecided" {
  if (Math.abs(dx) >= 10 && Math.abs(dx) >= Math.abs(dy) * 1.3) return "swipe";
  return Math.abs(dy) >= 10 && Math.abs(dy) > Math.abs(dx) ? "scroll" : "undecided";
}

/** A finger's distance is this much of a page. */
const PAGE_PX = 300;
const LAST = TAB_PATHS.length - 1;

export function dragged(from: number, dx: number): number {
  const p = from - dx / PAGE_PX;
  if (p < 0) return p * 0.3;
  return p > LAST ? LAST + (p - LAST) * 0.3 : p;
}

export function landing(pos: number, vel: number): number {
  const flick = Math.max(-0.5, Math.min(0.5, vel * 0.16));
  return Math.max(0, Math.min(LAST, Math.round(pos + flick)));
}
