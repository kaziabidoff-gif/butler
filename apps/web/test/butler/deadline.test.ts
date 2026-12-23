import { describe, expect, it } from "vitest";
import type { Task } from "@talorys/shared";
import { deadlineLabel, nextDeadline } from "../../src/butler/deadline";

const now = Date.parse("2026-12-24T06:00:00Z"); // 12:00 in Dhaka
const task = (id: string, due_at: string | null, status = "todo") => ({ id, title: id, due_at, status }) as Task;

describe("nextDeadline", () => {
  it("picks the soonest open task that is not yet due", () => {
    const tasks = [task("later", "2026-12-28T06:00:00Z"), task("overdue", "2026-12-20T06:00:00Z"), task("soon", "2026-12-25T06:00:00Z"), task("undated", null), task("done", "2026-12-24T07:00:00Z", "done")];
    expect(nextDeadline(tasks, now)?.id).toBe("soon");
  });

  it("returns nothing when no dated task is ahead", () => {
    expect(nextDeadline([task("undated", null)], now)).toBeNull();
  });
});

describe("deadlineLabel", () => {
  const label = (iso: string) => deadlineLabel(iso, now, "Asia/Dhaka", "en");

  it("says Today or Tomorrow in the owner's time zone", () => {
    expect(label("2026-12-24T12:00:00Z")).toBe("Today, 18:00");
    expect(label("2026-12-25T17:59:00Z")).toBe("Tomorrow, 23:59");
  });

  it("falls back to the date further out", () => {
    expect(label("2027-01-03T12:00:00Z")).toContain("Jan");
  });
});
