import { describe, expect, it } from "vitest";
import { quickAdd } from "../../src/butler/quickAdd";

const task = { title: "Call Mom", priority: "medium" as const, due_at: "2026-12-24T17:59:59.999Z", project_id: null };

describe("adding from the task box", () => {
  it("leaves an ordinary task as it was", () => {
    expect(quickAdd(task, "Asia/Dhaka")).toEqual({ path: "/tasks", body: task });
  });

  it("sends 'remind me' to Butler, with the chosen day on the owner's calendar", () => {
    const typed = { ...task, title: "Remind me to call Mom at 5 pm" };
    expect(quickAdd(typed, "Asia/Dhaka")).toEqual({ path: "/butler/typed", body: { ...typed, day: "2026-12-24" } });
    // 19:00 UTC is already the next day in Dhaka.
    expect(quickAdd({ ...typed, due_at: "2026-12-24T19:00:00Z" }, "Asia/Dhaka").body).toMatchObject({ day: "2026-12-25" });
    expect(quickAdd({ ...typed, due_at: null }, "Asia/Dhaka").body).toMatchObject({ day: null });
  });
});
