import { describe, expect, it } from "vitest";
import { readCommand, readWhen } from "../../src/butler/voice/command";

/** Thursday 24 December 2026, 18:00 in Dhaka. */
const NOW = new Date("2026-12-24T12:00:00Z");
const TZ = "Asia/Dhaka";
const add = (text: string) => {
  const found = readCommand(text, NOW, TZ);
  return found?.kind === "add" ? found : null;
};

describe("asking for a reminder", () => {
  it("reads the title, day and time in either order", () => {
    for (const text of ["Remind me to call Mom tomorrow at 5 pm.", "Hey Butler, remind me tomorrow at 5:00 p.m. to call Mom"]) {
      expect(add(text)).toMatchObject({ title: "Call Mom", when: { day: "2026-12-25", hour: 17, minute: 0, half: "pm" } });
    }
    expect(add("Add a task to submit the report on Friday at 17:30")).toMatchObject({ title: "Submit the report", when: { day: "2026-12-25", hour: 17, minute: 30 } });
    expect(add("Set a reminder for the exam on 3rd January at ten in the morning")).toMatchObject({ title: "Exam", when: { day: "2027-01-03", hour: 10, half: "am" } });
    expect(add("Remind me about the meeting the day after tomorrow at noon")).toMatchObject({ title: "Meeting", when: { day: "2026-12-26", hour: 12, half: "pm" } });
    expect(add("Remind me to stretch tonight at 9")).toMatchObject({ title: "Stretch", when: { day: "2026-12-24", hour: 21, half: "pm" } });
    expect(add("Add buy milk to my tasks tomorrow at 8am")).toMatchObject({ title: "Buy milk", when: { hour: 8 } });
  });

  it("does not choose morning or evening for a bare hour", () => {
    expect(add("Remind me to call Mom on Friday at 10")).toMatchObject({ when: { hour: 10, half: null } });
    expect(add("Remind me to call Mom on Friday at 10:00")).toMatchObject({ when: { hour: 10, half: null } });
  });

  it("leaves out what was not said", () => {
    expect(add("Remind me to call Mom")).toMatchObject({ title: "Call Mom", when: { day: null, hour: null } });
    expect(add("Remind me to call Mom next week")).toMatchObject({ title: "Call Mom", when: { day: null } });
    expect(add("Remind me to call Mom in 2 hours")).toMatchObject({ title: "Call Mom", when: { day: "2026-12-24", hour: 20, half: "pm" } });
    expect(add("Remind me to call Mom on Friday")).toMatchObject({ when: { day: "2026-12-25", hour: null } });
  });

  it("treats two days, two times or half past as unclear", () => {
    expect(add("Remind me to call Mom Friday or Monday at 5pm")?.when.day).toBe(null);
    expect(add("Remind me to call Mom tomorrow at 5pm or 6pm")?.when.hour).toBe(null);
    expect(add("Remind me to call Mom tomorrow at half past five")?.when.hour).toBe(null);
  });

  it("is not set off by a question", () => {
    for (const text of ["Remind me what is due today", "Can you remind me when the report is due?", "What is due tomorrow?", "Did you add a task?"]) {
      expect(readCommand(text, NOW, TZ)).toBe(null);
    }
  });

  it("knows undo and corrections", () => {
    for (const text of ["Undo.", "undo that", "No, remove it", "Delete that"]) expect(readCommand(text, NOW, TZ)).toEqual({ kind: "undo" });
    expect(readCommand("Change it to 11.", NOW, TZ)).toEqual({ kind: "change", rest: "11" });
    expect(readCommand("No, make it Monday at 9 pm", NOW, TZ)).toEqual({ kind: "change", rest: "Monday at 9 pm" });
    expect(readCommand("Delete the report", NOW, TZ)).toBe(null);
  });
});

describe("an answer to the question", () => {
  const answer = (text: string) => readWhen(text, NOW, TZ, { bare: true });

  it("is a day, a time or a part of the day and little else", () => {
    expect(answer("Friday at 10 am")).toMatchObject({ day: "2026-12-25", hour: 10, only: true });
    expect(answer("In the evening.")).toMatchObject({ half: "pm", hour: null, only: true });
    expect(answer("11")).toMatchObject({ hour: 11, half: null, only: true });
    expect(answer("What is due today?").only).toBe(false);
  });
});
