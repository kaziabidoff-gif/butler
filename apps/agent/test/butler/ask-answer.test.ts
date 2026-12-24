import { describe, expect, it } from "vitest";
import type { AIProvider } from "../../src/ai/provider";
import { answerDateQuestion, asksToChange } from "../../src/butler/ask/answer";
import { ANSWER_DEADLINE_MS, withDeadline } from "../../src/butler/ask/model";
import { OWNER_TITLE, plain } from "../../src/butler/ask/speech";

const TZ = "Asia/Dhaka";
const at = (local: string) => new Date(`${local}:00+06:00`);
// 24 December 2026 is a Thursday.
const NOW = at("2026-12-24T10:00");
const task = (title: string, local: string | null) => ({ title, due_at: local && at(local).toISOString() });

const TASKS = [
  task("old invoice", "2026-12-22T23:59"),
  task("standup", "2026-12-24T09:00"),
  task("report due Friday", "2026-12-24T17:00"),
  task("call the bank", "2026-12-25T23:59"),
  task("renew card", "2026-12-30T23:59"),
  task("next month", "2027-01-20T23:59"),
  task("someday", null),
];
const answer = (q: string, tasks = TASKS, now = NOW) => answerDateQuestion(q, tasks, now, TZ);

describe("answerDateQuestion", () => {
  it("answers what is due today, and mentions what is overdue", () => {
    expect(answer("What is due today?")).toBe("One thing today: report due Friday at 17:00. Also 2 are overdue.");
  });
  it("answers tomorrow", () => {
    expect(answer("what's due tomorrow")).toBe("One thing tomorrow: call the bank.");
  });
  it("answers the next seven days, naming the day", () => {
    expect(answer("What do I have this week?")).toBe(
      "3 things this week: report due Friday, today at 17:00; call the bank, Friday; renew card, Wednesday. Also 2 are overdue.",
    );
  });
  it("answers what is overdue", () => {
    expect(answer("Anything overdue?")).toBe("2 things overdue: old invoice, since Tuesday 22 December; standup, since today at 09:00.");
  });
  it("says when there is nothing", () => {
    expect(answer("what is due today", [])).toBe("Nothing today.");
    expect(answer("what is due tomorrow", [])).toBe("Nothing tomorrow.");
    expect(answer("what is due this week", [])).toBe("Nothing this week.");
    expect(answer("what is overdue", [])).toBe("Nothing's overdue.");
  });
  it("uses the owner's day late at night", () => {
    // 00:30 Friday in Dhaka is still Thursday in UTC.
    expect(answer("what is due today", TASKS, at("2026-12-25T00:30"))).toContain("call the bank");
  });
  it("crosses the year", () => {
    const eve = at("2026-12-31T23:00");
    expect(answer("what is due tomorrow", [task("fireworks", "2027-01-01T23:59")], eve)).toBe("One thing tomorrow: fireworks.");
  });
  it("reads three and offers the rest, where there can be a reply", () => {
    const many = Array.from({ length: 5 }, (_, i) => task(`t${i}`, "2026-12-24T23:59"));
    let rest: string[] = [];
    expect(answerDateQuestion("what is due today", many, NOW, TZ, (more) => (rest = more))).toBe("5 things today: t0; t1; t2. Want the rest?");
    expect(rest).toEqual(["t3", "t4"]);
  });
  it("reads at most three, so the reply stays short", () => {
    const many = Array.from({ length: 11 }, (_, i) => task(`t${i}`, "2026-12-24T23:59"));
    expect(answer("what is due today", many)).toBe("11 things today: t0; t1; t2; and 8 more.");
  });
  it.each(["today", "tasks today", "what are my tasks today", "my deadlines this week", "What’s due today?", "Is anything overdue"])(
    "recognises %s",
    (q) => expect(answer(q)).not.toBeNull(),
  );
  it.each([
    "how long will the report due today take",
    "which task should I do first",
    "what is due Friday",
    "delete everything due today",
    "what did I say about the report",
  ])("leaves %s to the model", (q) => expect(answer(q)).toBeNull());
});

describe("asksToChange", () => {
  it.each([
    "add milk to my list",
    "Remind me to call mom tomorrow",
    "please delete the report task",
    "can you mark the report done",
    "move the report to Friday",
    "I want to add a task",
    "remember to buy paper",
    "cancel my reminder",
  ])("spots %s", (q) => expect(asksToChange(q)).toBe(true));
  it.each(["what is due today", "did I finish the report", "what should I change first", "can you tell me what to finish first"])(
    "leaves %s as a question",
    (q) => expect(asksToChange(q)).toBe(false),
  );
});

describe("plain", () => {
  it("takes the title out unless this answer may use it, and never leaves it first", () => {
    expect(plain("Mr. Fool, you should call Mr. Fool's bank, mr fool.")).not.toContain(OWNER_TITLE);
    expect(plain("Mr. Fool, you're free today.", true)).toBe("You're free today.");
    expect(plain("You're free today, Mr. Fool.", true)).toBe("You're free today, Mr. Fool.");
  });
  it("removes Markdown, links, ids and tokens", () => {
    const out = plain("## Today\n- **report** [form](https://x.test/a) `now` 3f2b8c1a-9d4e-4f6a-8b2c-1a2b3c4d5e6f tev_abc123DEF https://x.test");
    expect(out).toBe("Today report form now");
  });
  it("stays short and ends on a whole word", () => {
    const out = plain("word ".repeat(300));
    expect(out.length).toBeLessThanOrEqual(420);
    expect(out.endsWith("word.")).toBe(true);
  });
});

describe("the deadline", () => {
  it("leaves room inside 25 seconds", () => {
    expect(ANSWER_DEADLINE_MS).toBeLessThan(25_000);
  });
  it("gives up on a model that does not return, and aborts it", async () => {
    let aborted = false;
    const hangs: Pick<AIProvider, "generate"> = {
      generate: (req) =>
        new Promise(() => {
          req.signal?.addEventListener("abort", () => {
            aborted = true;
          });
        }),
    };
    const result = await withDeadline((signal) => hangs.generate({ system: "", messages: [], maxOutputTokens: 1, signal }), 20);
    expect(result).toBe("timeout");
    expect(aborted).toBe(true);
  });
});
