/** Types for the approved star, which is kept exactly as designed in livingStar.js. */
export type StarState = "idle" | "listening" | "thinking" | "speaking";
export type Area = "study" | "code" | "projects" | "health" | "money" | "people";
export interface LivingStar {
  set(state: StarState): void;
  level(value: number): void;
  place(x: number, y: number, z: number): void;
  signs(need: Partial<Record<Area, "late" | "soon">>): void;
  sign(area: Area): void;
  cheer(power?: number): void;
  overdue(yes: boolean): void;
  destroy(): void;
}
export function livingStar(canvas: HTMLCanvasElement, options?: { fog?: boolean; small?: boolean; app?: boolean; secret?: string }): LivingStar | null;
