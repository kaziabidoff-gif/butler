import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLife } from "../../src/butler/life";

function setup({ reduced = false, hidden = false } = {}) {
  const animations: { cancel: ReturnType<typeof vi.fn>; frames: Keyframe[] }[] = [];
  const element = () => ({
    animate: (frames: Keyframe[]) => {
      const a = { cancel: vi.fn(), frames, onfinish: null };
      animations.push(a);
      return a;
    },
    style: {},
  });
  let onVisibility = () => {};
  const doc = {
    hidden,
    addEventListener: (_: string, fn: () => void) => {
      onVisibility = fn;
    },
    removeEventListener: vi.fn(),
  };
  const parts = { glow: element(), ember: element(), seek: element() };
  const env = { reducedMotion: () => reduced, document: doc };
  return { animations, doc, parts, env, change: () => onVisibility() };
}

describe("startLife", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("beats now and then at rest, never continuously", () => {
    const s = setup();
    startLife(s.parts as never, "idle", s.env as never);
    expect(s.animations).toHaveLength(0);
    vi.advanceTimersByTime(900);
    expect(s.animations).toHaveLength(2);
    vi.advanceTimersByTime(3000);
    expect(s.animations).toHaveLength(2);
    vi.advanceTimersByTime(10_000);
    expect(s.animations.length).toBeGreaterThan(2);
  });

  it("moves only transform and opacity", () => {
    const s = setup();
    startLife(s.parts as never, "idle", s.env as never);
    startLife(s.parts as never, "thinking", s.env as never);
    startLife(s.parts as never, "arrived", s.env as never);
    vi.advanceTimersByTime(20_000);
    const keys = new Set(s.animations.flatMap((a) => a.frames.flatMap((f) => Object.keys(f))));
    expect([...keys].sort()).toEqual(["offset", "opacity", "transform"]);
  });

  it("flares once when the answer arrives, then stays still", () => {
    const s = setup();
    startLife(s.parts as never, "arrived", s.env as never);
    vi.advanceTimersByTime(30_000);
    expect(s.animations).toHaveLength(1);
  });

  it("does nothing with Reduce Motion", () => {
    const s = setup({ reduced: true });
    startLife(s.parts as never, "thinking", s.env as never);
    vi.advanceTimersByTime(30_000);
    expect(s.animations).toHaveLength(0);
  });

  it("stops while the page is hidden and resumes when shown", () => {
    const s = setup();
    startLife(s.parts as never, "thinking", s.env as never);
    const before = s.animations.length;
    s.doc.hidden = true;
    s.change();
    expect(s.animations.every((a) => a.cancel.mock.calls.length > 0)).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(s.animations).toHaveLength(before);
    s.doc.hidden = false;
    s.change();
    expect(s.animations.length).toBeGreaterThan(before);
  });

  it("stops for good when the caller stops it", () => {
    const s = setup();
    const stop = startLife(s.parts as never, "thinking", s.env as never);
    const before = s.animations.length;
    stop();
    vi.advanceTimersByTime(10_000);
    expect(s.animations).toHaveLength(before);
    expect(s.doc.removeEventListener).toHaveBeenCalled();
  });
});
