/** Emblem motion, from the theme's life.js. Moves only transform and opacity, and only when it means something. */
export type LifeState = "idle" | "thinking" | "arrived";
export interface LifeParts {
  glow: HTMLElement | null;
  ember: HTMLElement | null;
  seek: HTMLElement | null;
}
export interface LifeEnv {
  reducedMotion: () => boolean;
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
}

const REST = 0.92;
const between = (a: number, b: number) => a + Math.random() * (b - a);

const browser = (): LifeEnv => ({
  reducedMotion: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  document,
});

export function startLife(parts: LifeParts, state: LifeState, env: LifeEnv = browser()): () => void {
  if (env.reducedMotion()) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const live = new Set<Animation>();

  const play = (el: HTMLElement | null, frames: Keyframe[], duration: number, more?: KeyframeAnimationOptions) => {
    if (!el) return;
    const animation = el.animate(frames, { duration, easing: "ease-out", ...more });
    live.add(animation);
    animation.onfinish = () => {
      // Hold the last position before letting the animation go.
      if (more?.fill) {
        el.style.transform = String(frames.at(-1)?.transform ?? "");
        animation.cancel();
      }
      live.delete(animation);
    };
  };
  const later = (run: () => void, ms: number) => {
    timer = setTimeout(run, ms);
  };

  const start: Record<LifeState, () => void> = {
    // At rest: one quiet double beat, never at the same interval.
    idle: () => {
      const beat = () => {
        const p = between(0.55, 1);
        const ms = between(1150, 1450);
        play(parts.ember, [{ opacity: 0, transform: "scale(.75)" }, { opacity: 0.6 * p, transform: "scale(.95)", offset: 0.14 }, { opacity: 0.12, transform: "scale(.85)", offset: 0.32 }, { opacity: 0.95 * p, transform: "scale(1.05)", offset: 0.46 }, { opacity: 0, transform: "scale(.8)" }], ms);
        play(parts.glow, [{ opacity: REST, transform: "scale(1)" }, { opacity: 1, transform: `scale(${1 + 0.015 * p})`, offset: 0.14 }, { opacity: REST, transform: "scale(1)", offset: 0.32 }, { opacity: 1, transform: `scale(${1 + 0.035 * p})`, offset: 0.46 }, { opacity: REST, transform: "scale(1)" }], ms);
        later(beat, Math.random() < 0.2 ? between(8000, 11_000) : between(3600, 6800));
      };
      later(beat, 900);
    },
    // Searching: the light moves from symbol to symbol, pausing at some.
    thinking: () => {
      let at = 0;
      const step = () => {
        const to = at + 18 * Math.ceil(between(0.2, 4));
        const ms = between(240, 520);
        play(parts.seek, [{ transform: `rotate(${at}deg)` }, { transform: `rotate(${to}deg)` }], ms, { fill: "forwards", easing: "cubic-bezier(.3,0,.2,1)" });
        at = to;
        later(step, ms + (Math.random() < 0.3 ? between(350, 700) : between(40, 160)));
      };
      step();
    },
    // Understood: one flare.
    arrived: () => play(parts.glow, [{ opacity: 0.5, transform: "scale(.88)" }, { opacity: 1, transform: "scale(1.16)", offset: 0.35 }, { opacity: REST, transform: "scale(1)" }], 700),
  };

  const halt = () => {
    clearTimeout(timer);
    for (const animation of live) animation.cancel();
    live.clear();
  };
  const onVisibility = () => {
    halt();
    if (!env.document.hidden) start[state]();
  };
  env.document.addEventListener("visibilitychange", onVisibility);
  if (!env.document.hidden) start[state]();

  return () => {
    env.document.removeEventListener("visibilitychange", onVisibility);
    halt();
    if (parts.seek) parts.seek.style.transform = "";
  };
}
