import { describe, expect, it } from "vitest";
import { parseDue } from "../../src/butler/dates/parse";
import { confirmationText, reminderTime } from "../../src/butler/dates/reminder";
import { toLocalMinute } from "../../src/services/time";

const TZ = "Asia/Dhaka"; // UTC+6, no daylight saving
/** A fixed clock: a local Dhaka wall time as an instant. */
const at = (local: string) => new Date(`${local}:00+06:00`);
// 24 December 2026 is a Thursday.
const THU = at("2026-12-24T10:00");

const due = (text: string, now = THU) => {
  const d = parseDue(text, now, TZ);
  return d && toLocalMinute(d, TZ);
};

describe("parseDue: supported phrases", () => {
  it.each([
    ["report due today", "2026-12-24T23:59"],
    ["finish it tonight", "2026-12-24T23:59"],
    ["report due tomorrow", "2026-12-25T23:59"],
    ["report due Friday", "2026-12-25T23:59"],
    ["report due Thursday", "2026-12-24T23:59"], // includes today
    ["report due next Friday", "2027-01-01T23:59"],
    ["report due next Thursday", "2026-12-31T23:59"],
    ["submit the form in 3 days", "2026-12-27T23:59"],
    ["renew the card in 2 weeks", "2027-01-07T23:59"],
    ["fees due 5 January", "2027-01-05T23:59"],
    ["fees due January 5th", "2027-01-05T23:59"],
    ["fees due on the 5th of January", "2027-01-05T23:59"],
    ["fees due 24 December", "2026-12-24T23:59"],
    ["fees due 23 December", "2027-12-23T23:59"], // already past, so next year
    ["fees due 5 January 2028", "2028-01-05T23:59"],
    ["fees due 5/1", "2027-01-05T23:59"], // day first
    ["fees due 05/01/2027", "2027-01-05T23:59"],
    ["fees due 5-1-27", "2027-01-05T23:59"],
    ["report due Friday at 5 pm", "2026-12-25T17:00"],
    ["report due Friday at 5:30 p.m.", "2026-12-25T17:30"],
    ["report due at 5 pm Friday", "2026-12-25T17:00"],
    ["report due by 5pm tomorrow", "2026-12-25T17:00"],
    ["call the bank at 9 am tomorrow", "2026-12-25T09:00"],
    ["report due Friday at 17:00", "2026-12-25T17:00"],
    ["submit at 12 am on Friday", "2026-12-25T00:00"],
    ["submit at 12 pm on Friday", "2026-12-25T12:00"],
  ])("%s -> %s", (text, expected) => {
    expect(due(text)).toBe(expected);
  });
});

describe("parseDue: a date counts only after due, by, before, on, or at the end", () => {
  it.each([
    ["by Friday send the report", "2026-12-25T23:59"],
    ["pay before Monday or lose the seat", "2026-12-28T23:59"],
    ["on Sunday clean the desk", "2026-12-27T23:59"],
    ["Report Due: Friday.", "2026-12-25T23:59"],
    ["email the class notes Sunday", "2026-12-27T23:59"],
  ])("dates %s", (text, expected) => {
    expect(due(text)).toBe(expected);
  });

  it.each([
    "Email the Sunday class notes",
    "tomorrow never dies is worth watching",
    "call May about the report",
    "read chapters 3-4",
    "solve 1/2 of the sheet",
    "notes on Sunday's class are missing",
    "buy printer paper",
    "call mom at 5 pm",
    "fees due 31 February",
    "fees due 13/13",
  ])("leaves %s undated", (text) => {
    expect(due(text)).toBeNull();
  });

  it("prefers the date after 'due' when a note holds two", () => {
    expect(due("report due Friday, discuss on Monday")).toBe("2026-12-25T23:59");
  });
});

describe("parseDue: owner's time zone, late evening and year end", () => {
  it("uses the Dhaka day when UTC is still on the day before", () => {
    // 00:30 Friday in Dhaka is 18:30 Thursday UTC.
    expect(due("report due today", at("2026-12-25T00:30"))).toBe("2026-12-25T23:59");
  });
  it("late in the evening, tomorrow is the next calendar day", () => {
    expect(due("report due tomorrow", at("2026-12-24T23:50"))).toBe("2026-12-25T23:59");
  });
  it("crosses the year", () => {
    const eve = at("2026-12-31T23:30");
    expect(due("report due tomorrow", eve)).toBe("2027-01-01T23:59");
    expect(due("report due Friday", eve)).toBe("2027-01-01T23:59");
    expect(due("report due in 3 days", eve)).toBe("2027-01-03T23:59");
    expect(due("report due 1 January", eve)).toBe("2027-01-01T23:59");
    expect(due("report due 31 December", eve)).toBe("2026-12-31T23:59");
  });
  it("finds the next leap day", () => {
    expect(due("party on 29 February")).toBe("2028-02-29T23:59");
  });
});

describe("reminderTime", () => {
  const remind = (dueLocal: string, nowLocal: string) => {
    const r = reminderTime(at(dueLocal), at(nowLocal), TZ);
    return r && toLocalMinute(r, TZ);
  };

  it("is 18:00 the day before", () => {
    expect(remind("2026-12-25T23:59", "2026-12-24T10:00")).toBe("2026-12-24T18:00");
  });
  it("falls back to 09:00 on the due day", () => {
    expect(remind("2026-12-25T23:59", "2026-12-24T23:30")).toBe("2026-12-25T09:00");
  });
  it("then to one hour before the due time", () => {
    expect(remind("2026-12-24T23:59", "2026-12-24T12:00")).toBe("2026-12-24T22:59");
  });
  it("never lands after the due time", () => {
    expect(remind("2026-12-25T07:00", "2026-12-24T23:00")).toBe("2026-12-25T06:00");
  });
  it("is nothing when every choice has passed", () => {
    expect(remind("2026-12-24T23:59", "2026-12-25T00:00")).toBeNull();
    expect(remind("2026-12-24T09:00", "2026-12-24T10:00")).toBeNull();
  });
  it("crosses the year", () => {
    expect(remind("2027-01-01T23:59", "2026-12-30T10:00")).toBe("2026-12-31T18:00");
  });
});

describe("confirmationText", () => {
  it("shows the full result", () => {
    expect(confirmationText("report due Friday", at("2026-12-25T23:59"), at("2026-12-24T18:00"), THU, TZ)).toBe(
      "Report due Friday. Due Fri 25 Dec, 23:59. Reminder Thu 24 Dec, 18:00.",
    );
  });
  it("says when there is no reminder", () => {
    expect(confirmationText("Report due today.", at("2026-12-24T23:59"), null, at("2026-12-24T23:30"), TZ)).toBe(
      "Report due today. Due Thu 24 Dec, 23:59. No reminder: the reminder times have already passed.",
    );
  });
  it("adds the year when the date is most of a year away", () => {
    expect(confirmationText("fees due 23 December", at("2027-12-23T23:59"), at("2027-12-22T18:00"), THU, TZ)).toContain(
      "Due Thu 23 Dec 2027, 23:59.",
    );
  });
});
