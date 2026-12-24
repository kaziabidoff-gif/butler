import { describe, expect, it } from "vitest";
import { cornerSeat, dragPlace, placeOf } from "../../src/butler/sky/places";
import { axisOf, dragged, isDeep, landing, mayStartSwipe, pageStyle, spring, tabOf } from "../../src/butler/sky/motion";

describe("pages", () => {
  it("knows the four tabs, and which pages are inside More", () => {
    expect(["/today", "/tasks", "/chat/abc", "/more"].map(tabOf)).toEqual([0, 1, 2, 3]);
    expect(tabOf("/notes/1")).toBe(null);
    expect(["/projects", "/notes/1", "/memory", "/automations", "/events", "/settings/mcp-oauth"].every(isDeep)).toBe(true);
    expect(isDeep("/tasks")).toBe(false);
  });

  it("slides and fades as designed", () => {
    expect(pageStyle(0)).toEqual({ transform: "", opacity: "" });
    expect(pageStyle(0.5)).toEqual({ transform: "translate3d(150px,0,0) scale(0.965)", opacity: "0.15" });
    expect(pageStyle(-1).opacity).toBe("0");
  });

  it("settles on the goal", () => {
    let at = { pos: 0, vel: 0 };
    for (let i = 0; i < 120; i++) at = spring(at, 1, 1 / 60);
    expect(at).toEqual({ pos: 1, vel: 0 });
  });
});

describe("swiping", () => {
  const start = { x: 200, width: 390, pointerType: "touch" };

  it("starts for a finger away from the edges, so the iPhone's back gesture stays", () => {
    expect(mayStartSwipe(start)).toBe(true);
    expect(mayStartSwipe({ ...start, x: 20 })).toBe(false);
    expect(mayStartSwipe({ ...start, x: 375 })).toBe(false);
    expect(mayStartSwipe({ ...start, pointerType: "mouse" })).toBe(false);
  });

  it("tells a swipe from a scroll", () => {
    expect(axisOf(5, 2)).toBe("undecided");
    expect(axisOf(20, 5)).toBe("swipe");
    expect(axisOf(12, 11)).toBe("undecided");
    expect(axisOf(4, 20)).toBe("scroll");
  });

  it("follows the finger, stiffly past either end", () => {
    expect(dragged(1, -150)).toBe(1.5);
    expect(dragged(0, 300)).toBeCloseTo(-0.3);
    expect(dragged(3, -300)).toBeCloseTo(3.3);
  });

  it("lands on the nearest page, helped by a flick", () => {
    expect(landing(1.4, 0)).toBe(1);
    expect(landing(1.4, 2)).toBe(2);
    expect(landing(1.4, 100)).toBe(2);
    expect(landing(-0.2, -5)).toBe(0);
    expect(landing(3.1, 5)).toBe(3);
  });
});

describe("where the star is put", () => {
  const canvas = { left: 0, top: 0, width: 390, height: 844 };

  it("sits on the page's own seat, at its size", () => {
    const at = placeOf({ left: 45, top: 195, width: 300, height: 300 }, canvas);
    expect(at[0]).toBe(0);
    expect(at[1]).toBeCloseTo(-0.091, 3);
    expect(at[2]).toBeCloseTo(1, 5);
  });

  it("measures from the canvas, which need not start at the window's edge", () => {
    const at = placeOf({ left: 440, top: 200, width: 200, height: 200 }, { left: 240, top: 0, width: 600, height: 600 });
    expect(at[0]).toBe(0);
    expect(at[1]).toBe(0);
    expect(at[2]).toBeCloseTo(200 / (600 * (300 / 390)), 5);
  });

  it("has a small seat at the top right for pages without one", () => {
    expect(cornerSeat(canvas, 56)).toEqual({ left: 270, top: 56, width: 80, height: 80 });
  });

  it("glides between the designed places under a finger, dipping between Tasks and Chat", () => {
    expect(dragPlace(0)).toEqual([0, -0.091, 1]);
    expect(dragPlace(3)).toEqual([0, -0.225, 0.58]);
    const mid = dragPlace(1.5);
    expect(mid[0]).toBeCloseTo(0.2);
    expect(mid[2]).toBeCloseTo(0.39);
  });
});
