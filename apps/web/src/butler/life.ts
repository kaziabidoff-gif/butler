/** Emblem motion. Moves only transform and opacity, and only when something real happens. */
export type Mode = "still" | "rest" | "thinking";
export type Beat = "open" | "press" | "key" | "send" | "added" | "completed" | "failed" | "text" | "sound";
export interface LifeParts {
  root: HTMLElement | null;
  glow: HTMLElement | null;
  ember: HTMLElement | null;
  seek: HTMLElement | null;
  rings: HTMLElement[];
}
export interface LifeEnv {
  reducedMotion: () => boolean;
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
}

/** The glow's still opacity, the same as in theme.css. */
const REST = 0.7;
/** At most eight glints a second. */
const KEY_EVERY = 125;
const TEXT_EVERY = 200;
const between = (a: number, b: number) => a + Math.random() * (b - a);

export const browserEnv = (): LifeEnv => ({
  reducedMotion: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  document,
});

export function createLife(parts: LifeParts, env: LifeEnv = browserEnv()) {
  let mode: Mode = "still";
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The heartbeat waits until the owner stops typing or a reply stops arriving. */
  let quietUntil = 0;
  let lastKey = -KEY_EVERY;
  let lastText = -TEXT_EVERY;
  let ring = 0;
  let angle = 0;
  const live = new Set<Animation>();

  const play = (el: HTMLElement | null | undefined, frames: Keyframe[], duration: number, more?: KeyframeAnimationOptions) => {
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
  const still = () => env.reducedMotion() || env.document.hidden;
  const frame = (opacity: number, scale: number, offset?: number): Keyframe => ({ opacity, transform: `scale(${scale})`, ...(offset === undefined ? {} : { offset }) });

  const heartbeat = () => {
    const wait = quietUntil - Date.now();
    if (wait > 0) {
      timer = setTimeout(heartbeat, wait);
      return;
    }
    const p = between(0.8, 1);
    const ms = between(1100, 1300);
    play(parts.ember, [frame(0, 0.75), frame(0.7 * p, 1, 0.14), frame(0.15, 0.85, 0.32), frame(p, 1.15, 0.46), frame(0, 0.8)], ms);
    play(parts.glow, [frame(REST, 1), frame(0.95, 1 + 0.07 * p, 0.14), frame(REST, 1, 0.32), frame(1, 1 + 0.14 * p, 0.46), frame(REST, 1)], ms);
    timer = setTimeout(heartbeat, between(3000, 6000));
  };
  // The light moves from symbol to symbol, pausing at some.
  const search = () => {
    const to = angle + 18 * Math.ceil(between(0.2, 4));
    const ms = between(240, 520);
    play(parts.seek, [{ transform: `rotate(${angle}deg)` }, { transform: `rotate(${to}deg)` }], ms, { fill: "forwards", easing: "cubic-bezier(.3,0,.2,1)" });
    angle = to;
    timer = setTimeout(search, ms + (Math.random() < 0.3 ? between(350, 700) : between(40, 160)));
  };

  const wave = (power: number, ms: number) => {
    const el = parts.rings[ring++ % Math.max(1, parts.rings.length)];
    play(el, [frame(power, 0.75), frame(0, 1.05 + 0.3 * power)], ms);
  };
  const pulse = (power: number, ms: number) => play(parts.glow, [frame(REST, 1), frame(1, 1 + 0.09 * power, 0.3), frame(REST, 1)], ms);

  const beats: Record<Beat, (power: number) => void> = {
    // The star lights up once.
    open: () => {
      play(parts.glow, [frame(0, 0.8), frame(1, 1.18, 0.55), frame(REST, 1)], 1100);
      play(parts.ember, [frame(0, 0.6), frame(1, 1.2, 0.5), frame(0, 1)], 1100);
    },
    press: () => {
      play(parts.root, [{ transform: "scale(1)" }, { transform: "scale(.94)", offset: 0.35 }, { transform: "scale(1)" }], 280);
      play(parts.glow, [frame(REST, 1), frame(1, 1.06, 0.35), frame(REST, 1)], 280);
    },
    key: () => {
      if (Date.now() - lastKey < KEY_EVERY) return;
      lastKey = Date.now();
      play(parts.ember, [frame(0, 0.6), frame(0.9, 0.95, 0.3), frame(0, 0.8)], 200);
    },
    send: () => wave(0.9, 700),
    added: () => wave(1, 900),
    completed: () => {
      play(parts.glow, [frame(REST, 1), frame(1, 1.3, 0.25), frame(REST, 1)], 900);
      play(parts.ember, [frame(0, 0.7), frame(1, 1.6, 0.25), frame(0, 1.2)], 900);
    },
    failed: () => play(parts.glow, [frame(REST, 1), frame(0.12, 0.94, 0.2), frame(0.12, 0.94, 0.7), frame(REST, 1)], 1500),
    text: () => {
      if (Date.now() - lastText < TEXT_EVERY) return;
      lastText = Date.now();
      pulse(0.8, 260);
    },
    // One ring for each word or sound.
    sound: (power) => {
      wave(power, 900);
      pulse(power * 0.6, 260);
    },
  };

  const halt = () => {
    clearTimeout(timer);
    for (const animation of live) animation.cancel();
    live.clear();
  };
  const run = () => {
    halt();
    if (stopped || still()) return;
    if (mode === "rest") timer = setTimeout(heartbeat, 800);
    if (mode === "thinking") search();
  };
  env.document.addEventListener("visibilitychange", run);

  return {
    setMode(next: Mode) {
      if (next === mode) return;
      mode = next;
      if (parts.seek) parts.seek.style.transform = "";
      angle = 0;
      run();
    },
    react(beat: Beat, power = 0.8) {
      if (stopped || still()) return;
      if (beat === "key") quietUntil = Date.now() + 1500;
      if (beat === "text" || beat === "sound") quietUntil = Date.now() + 4000;
      beats[beat](power);
    },
    stop() {
      stopped = true;
      env.document.removeEventListener("visibilitychange", run);
      halt();
    },
  };
}

/** The fog drifts, very slowly. Returns a way to stop it. */
export function drift(el: HTMLElement, env: LifeEnv = browserEnv()): () => void {
  let animation: Animation | undefined;
  const run = () => {
    animation?.cancel();
    animation = undefined;
    if (env.reducedMotion() || env.document.hidden) return;
    animation = el.animate([{ transform: "translateX(-4%)" }, { transform: "translateX(4%)" }], {
      duration: 40_000,
      iterations: Number.POSITIVE_INFINITY,
      direction: "alternate",
      easing: "ease-in-out",
    });
  };
  env.document.addEventListener("visibilitychange", run);
  run();
  return () => {
    env.document.removeEventListener("visibilitychange", run);
    animation?.cancel();
  };
}
