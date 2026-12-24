import { describe, expect, it, vi } from "vitest";
import { modeFor, react, SECRET } from "../../src/butler/sky/mode";

const star = () => ({ set: vi.fn(), level: vi.fn(), place: vi.fn(), signs: vi.fn(), sign: vi.fn(), cheer: vi.fn(), overdue: vi.fn(), destroy: vi.fn() });

describe("the star's state", () => {
  it("follows the conversation first, then the chat", () => {
    expect(modeFor("listening", "waiting")).toBe("listening");
    expect(modeFor("thinking", null)).toBe("thinking");
    expect(modeFor("speaking", null)).toBe("speaking");
    expect(modeFor("starting", null)).toBe("idle");
    expect(modeFor("ended", "answering")).toBe("idle");
    expect(modeFor(null, "waiting")).toBe("thinking");
    expect(modeFor(null, "answering")).toBe("speaking");
    expect(modeFor(null, null)).toBe("idle");
  });

  it("is moved by real sounds and events", () => {
    const s = star();
    react(s, "sound", 0.8);
    expect(s.level).toHaveBeenCalledWith(0.8);
    react(s, "completed");
    expect(s.cheer).toHaveBeenCalledWith(1);
    react(s, "failed");
    expect(s.cheer).toHaveBeenCalledTimes(1);
  });

  it("keeps the secret line in one place", () => {
    expect(SECRET).toBe("THE FOG KEEPS");
  });
});
