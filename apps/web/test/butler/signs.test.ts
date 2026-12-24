import { describe, expect, it } from "vitest";
import { areaOf, needsFrom } from "../../src/butler/sky/signs";

describe("a task's sign", () => {
  it("comes from fixed words in the title", () => {
    expect(areaOf("Return the library book")).toBe("study");
    expect(areaOf("Fix the login bug")).toBe("code");
    expect(areaOf("Finish the report")).toBe("projects");
    expect(areaOf("Book the dentist")).toBe("health");
    expect(areaOf("Buy printer paper")).toBe("money");
    expect(areaOf("Call Mother")).toBe("people");
  });

  it("matches whole words only", () => {
    expect(areaOf("Run the payload sweep")).toBe(null);
    expect(areaOf("Encode the classic")).toBe(null);
  });

  it("uses the project's name when the title says nothing", () => {
    expect(areaOf("Sort it out", "Thesis")).toBe("study");
    expect(areaOf("Pay the fee", "Thesis")).toBe("money");
  });

  it("is none when unsure", () => {
    expect(areaOf("Water the plants")).toBe(null);
    expect(areaOf("Pay for the exam")).toBe(null);
    expect(areaOf("Sort it out", "Code and money")).toBe(null);
  });
});

describe("which signs stay lit", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  const task = (title: string, due_at: string | null, extra: object = {}) => ({ title, due_at, project_id: null, status: "todo" as const, ...extra });

  it("is late for an overdue task and soon within two days, and late wins", () => {
    expect(
      needsFrom(
        [task("Exam prep", "2026-12-25T10:00:00Z"), task("Lecture notes", "2026-12-20T10:00:00Z"), task("Pay rent", "2026-12-26T11:00:00Z"), task("Call Dad", "2026-12-30T10:00:00Z"), task("Gym", null)],
        [],
        now,
      ),
    ).toEqual({ study: "late", money: "soon" });
  });

  it("ignores finished tasks and reads project names", () => {
    expect(needsFrom([task("Old bug", "2026-12-01T00:00:00Z", { status: "done" }), task("Sort it", "2026-12-25T00:00:00Z", { project_id: "p1" })], [{ id: "p1", name: "Thesis" }], now)).toEqual({ study: "soon" });
  });
});
