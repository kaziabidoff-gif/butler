import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beatForChatEvent, beatForRequest, createStage } from "../../src/butler/pulse";

const member = (rank: number) => ({ rank, setActive: vi.fn(), react: vi.fn() });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the stage", () => {
  it("lets only the highest emblem move", () => {
    const stage = createStage();
    const header = member(1);
    const page = member(2);
    stage.join(header);
    const leave = stage.join(page);
    stage.emit("added");
    expect(page.react).toHaveBeenCalledWith("added", undefined);
    expect(header.react).not.toHaveBeenCalled();
    expect(header.setActive).toHaveBeenLastCalledWith(false);
    expect(page.setActive).toHaveBeenLastCalledWith(true);
    leave();
    stage.emit("completed");
    expect(header.react).toHaveBeenCalledWith("completed", undefined);
    expect(header.setActive).toHaveBeenLastCalledWith(true);
  });

  it("lights the page's star once when the app opens", () => {
    const stage = createStage();
    const header = member(1);
    const page = member(2);
    stage.open();
    stage.join(header);
    expect(header.react).not.toHaveBeenCalled();
    stage.join(page)();
    stage.join(page);
    vi.advanceTimersByTime(5000);
    expect(page.react.mock.calls.filter(([b]) => b === "open")).toHaveLength(1);
    expect(header.react).not.toHaveBeenCalled();
  });

  it("lights the small star when the page has none", () => {
    const stage = createStage();
    const header = member(1);
    stage.open();
    stage.join(header);
    vi.advanceTimersByTime(1500);
    expect(header.react).toHaveBeenCalledWith("open", undefined);
  });
});

describe("what requests and replies mean", () => {
  it.each([
    ["POST", "/tasks", { title: "x" }, true, "added"],
    ["PATCH", "/tasks/abc", { status: "done" }, true, "completed"],
    ["PATCH", "/tasks/abc", { title: "y" }, true, null],
    ["GET", "/tasks", undefined, false, null],
    ["DELETE", "/notes/1", undefined, false, "failed"],
    ["POST", "/auth/login", { password: "x" }, false, "failed"],
    ["POST", "/tasks", { title: "x" }, false, "failed"],
  ])("%s %s (ok=%3$s) is %s", (method, path, body, ok, beat) => {
    expect(beatForRequest(method, path, body, ok)).toBe(beat);
  });

  it("follows a chat reply", () => {
    const tool = (name: string, status: string) => ({ type: "tool", tool: { id: "1", name, label: "", status } });
    expect(beatForChatEvent({ type: "text", delta: "Hi" } as never)).toBe("text");
    expect(beatForChatEvent(tool("create_task", "success") as never)).toBe("added");
    expect(beatForChatEvent(tool("complete_task", "success") as never)).toBe("completed");
    expect(beatForChatEvent(tool("create_task", "running") as never)).toBeNull();
    expect(beatForChatEvent(tool("search_web", "error") as never)).toBe("failed");
    expect(beatForChatEvent({ type: "error", code: "INTERNAL_ERROR", message: "no" } as never)).toBe("failed");
  });
});
