import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Beat, createLife, drift } from "../../src/butler/life";

type Fake = { target: string; frames: Keyframe[]; cancel: ReturnType<typeof vi.fn>; onfinish: null };

function setup({ reduced = false, hidden = false } = {}) {
  const animations: Fake[] = [];
  const element = (target: string) => ({
    animate: (frames: Keyframe[]) => {
      const a = { target, frames, cancel: vi.fn(), onfinish: null };
      animations.push(a);
      return a;
    },
    style: {} as Record<string, string>,
  });
  const listeners = new Set<() => void>();
  const doc = {
    hidden,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  const parts = {
    root: element("root"),
    glow: element("glow"),
    ember: element("ember"),
    seek: element("seek"),
    rings: [element("ring"), element("ring"), element("ring")],
  };
  const env = { reducedMotion: () => reduced, document: doc };
  const life = createLife(parts as never, env as never);
  const targets = () => animations.map((a) => a.target).sort();
  return { animations, targets, doc, parts, env, life, listeners, show: (shown: boolean) => { doc.hidden = !shown; for (const fn of listeners) fn(); } };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("resting", () => {
  it("beats every three to six seconds", () => {
    const s = setup();
    s.life.setMode("rest");
    const beats: number[] = [];
    let seen = 0;
    for (let t = 100; t <= 60_000; t += 100) {
      vi.advanceTimersByTime(100);
      if (s.animations.length > seen) beats.push(t);
      seen = s.animations.length;
    }
    const gaps = beats.slice(1).map((t, i) => t - beats[i]!);
    expect(beats[0]).toBeLessThanOrEqual(1000);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(3000);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(6100);
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });

  it("is easy to see: the glow grows by a tenth and brightens fully", () => {
    const s = setup();
    s.life.setMode("rest");
    vi.advanceTimersByTime(1000);
    const glow = s.animations.find((a) => a.target === "glow")!;
    const scales = glow.frames.map((f) => Number(/scale\(([\d.]+)\)/.exec(String(f.transform))![1]));
    expect(Math.max(...scales)).toBeGreaterThanOrEqual(1.1);
    expect(Math.max(...glow.frames.map((f) => Number(f.opacity)))).toBe(1);
    expect(Math.min(...glow.frames.map((f) => Number(f.opacity)))).toBeLessThanOrEqual(0.7);
  });

  it("does not beat while still", () => {
    const s = setup();
    s.life.setMode("still");
    vi.advanceTimersByTime(30_000);
    expect(s.animations).toHaveLength(0);
  });
});

describe("each event has its own movement", () => {
  const moved = (beat: Beat) => {
    const s = setup();
    s.life.react(beat);
    return { targets: s.targets(), shape: JSON.stringify(s.animations.map((a) => [a.target, a.frames])) };
  };

  it.each<[Beat, string[]]>([
    ["open", ["ember", "glow"]],
    ["press", ["glow", "root"]],
    ["key", ["ember"]],
    ["send", ["ring"]],
    ["added", ["ring"]],
    ["completed", ["ember", "glow"]],
    ["failed", ["glow"]],
    ["text", ["glow"]],
    ["sound", ["glow", "ring"]],
  ])("%s moves %j", (beat, targets) => {
    expect(moved(beat).targets).toEqual(targets);
  });

  it("tells open, completed and failed apart", () => {
    expect(new Set([moved("open").shape, moved("completed").shape, moved("failed").shape]).size).toBe(3);
  });

  it("dims the glow when something fails", () => {
    const s = setup();
    s.life.react("failed");
    expect(Math.min(...s.animations[0]!.frames.map((f) => Number(f.opacity)))).toBeLessThan(0.3);
  });

  it("steps the light while working on an answer, until told otherwise", () => {
    const s = setup();
    s.life.setMode("thinking");
    vi.advanceTimersByTime(3000);
    expect(new Set(s.targets())).toEqual(new Set(["seek"]));
    const count = s.animations.length;
    expect(count).toBeGreaterThan(3);
    s.life.setMode("still");
    vi.advanceTimersByTime(10_000);
    expect(s.animations).toHaveLength(count);
  });

  it("glints at most eight times a second while typing", () => {
    const s = setup();
    for (let i = 0; i < 100; i++) {
      s.life.react("key");
      vi.advanceTimersByTime(10);
    }
    expect(s.animations.length).toBeLessThanOrEqual(8);
    expect(s.animations.length).toBeGreaterThanOrEqual(7);
  });

  it("holds the heartbeat while typing and picks it up after a pause", () => {
    const s = setup();
    s.life.setMode("rest");
    for (let i = 0; i < 40; i++) {
      s.life.react("key");
      vi.advanceTimersByTime(250);
    }
    expect(s.animations.filter((a) => a.target === "glow")).toHaveLength(0);
    vi.advanceTimersByTime(4000);
    expect(s.animations.filter((a) => a.target === "glow").length).toBeGreaterThan(0);
  });

  it("moves only transform and opacity", () => {
    const s = setup();
    for (const beat of ["open", "press", "key", "send", "added", "completed", "failed", "text", "sound"] as const) s.life.react(beat);
    s.life.setMode("rest");
    vi.advanceTimersByTime(20_000);
    s.life.setMode("thinking");
    vi.advanceTimersByTime(3000);
    const keys = new Set(s.animations.flatMap((a) => a.frames.flatMap((f) => Object.keys(f))));
    expect([...keys].sort()).toEqual(["offset", "opacity", "transform"]);
  });
});

describe("when nothing should move", () => {
  it("does nothing with Reduce Motion", () => {
    const s = setup({ reduced: true });
    s.life.setMode("rest");
    s.life.react("completed");
    s.life.setMode("thinking");
    vi.advanceTimersByTime(30_000);
    expect(s.animations).toHaveLength(0);
  });

  it("stops everything while the page is hidden and resumes when shown", () => {
    const s = setup();
    s.life.setMode("thinking");
    s.life.react("completed");
    s.show(false);
    expect(s.animations.every((a) => a.cancel.mock.calls.length > 0)).toBe(true);
    const count = s.animations.length;
    s.life.react("added");
    vi.advanceTimersByTime(10_000);
    expect(s.animations).toHaveLength(count);
    s.show(true);
    expect(s.animations.length).toBeGreaterThan(count);
  });

  it("stops for good when the caller stops it", () => {
    const s = setup();
    s.life.setMode("thinking");
    const count = s.animations.length;
    s.life.stop();
    vi.advanceTimersByTime(10_000);
    s.life.react("completed");
    expect(s.animations).toHaveLength(count);
    expect(s.listeners.size).toBe(0);
  });
});

describe("the fog", () => {
  it("drifts very slowly, and not when hidden or with Reduce Motion", () => {
    const s = setup();
    const stop = drift(s.parts.glow as never, s.env as never);
    expect(s.animations).toHaveLength(1);
    s.show(false);
    expect(s.animations[0]!.cancel).toHaveBeenCalled();
    s.show(true);
    expect(s.animations).toHaveLength(2);
    stop();
    expect(s.animations[1]!.cancel).toHaveBeenCalled();
    const calm = setup({ reduced: true });
    drift(calm.parts.glow as never, calm.env as never);
    expect(calm.animations).toHaveLength(0);
  });
});
