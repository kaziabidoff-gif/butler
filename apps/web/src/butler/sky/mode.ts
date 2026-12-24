/** What the star is doing, from the real conversation, the real chat and real events. */
import type { Beat } from "../life";
import type { Phase } from "../talk/talk";
import type { LivingStar, StarState } from "./livingStar.js";

/** Cut into the star's rings. */
export const SECRET = "THE FOG KEEPS";

export type ChatMode = "waiting" | "answering" | null;

export function modeFor(talk: Phase | null, chat: ChatMode): StarState {
  if (talk) return talk === "listening" || talk === "thinking" || talk === "speaking" ? talk : "idle";
  if (chat === "waiting") return "thinking";
  return chat === "answering" ? "speaking" : "idle";
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

export function react(star: LivingStar, beat: Beat, power = 0.8): void {
  if (beat === "open" || beat === "completed") star.cheer(1);
  else if (beat === "send" || beat === "added") star.cheer(0.6);
  else if (beat === "press") star.level(0.7);
  else if (beat === "key") star.level(between(0.42, 0.72));
  else if (beat === "text") star.level(between(0.5, 0.9));
  else if (beat === "sound") star.level(power);
}
