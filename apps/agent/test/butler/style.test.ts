import { beforeEach, describe, expect, it } from "vitest";
import { greeting, humanize, OPENINGS, voicing } from "../../src/butler/ask/style";
import { inAgent } from "../helpers";

const TZ = "Asia/Dhaka";
const at = (local: string) => new Date(`${local}:00+06:00`);
// 24 December 2026 is a Thursday.
const NOW = at("2026-12-24T10:00");
const spoken = (text: string) => humanize(text, NOW, TZ);

describe("times said the way people say them", () => {
  it.each([
    ["Added: Call Mom, Thursday 24 December at 20:00.", "Added: Call Mom, tonight at 8."],
    ["Call Mom, Friday 25 December at 10:00.", "Call Mom, tomorrow at 10."],
    ["I'll remind you Monday 28 December at 08:30.", "I'll remind you Monday at 8:30 in the morning."],
    ["since Tuesday 22 December at 09:00", "since last Tuesday at 9"],
    ["due 2026-12-25 20:00", "due tomorrow at 8 in the evening"],
    ["due 2026-12-25", "due tomorrow"],
    ["report at 17:00; standup at 12:00", "report at 5; standup at noon"],
    ["today at 21:15", "tonight at 9:15"],
    ["Wednesday 20 January at 09:00", "20 January at 9"],
  ])("says %j", (written, said) => expect(spoken(written)).toBe(said));
  it("greets by the owner's time, in five words or fewer", () => {
    expect(greeting(at("2026-12-24T08:00"), TZ)).toBe("Good morning, Mr. Fool.");
    expect(greeting(at("2026-12-24T13:00"), TZ)).toBe("Good afternoon, Mr. Fool.");
    expect(greeting(at("2026-12-24T22:00"), TZ)).toBe("Good evening, Mr. Fool.");
  });
});

describe("when the title is used", () => {
  beforeEach(async () => {
    await inAgent((a) => a.services.settings.delete("butler.voice.style"));
  });

  const run = (lines: { text: string; kind?: "answer" | "confirm" | "plain" }[], question = "what is due today", gapMs = 60_000) =>
    inAgent((a) =>
      lines.map((line, i) => {
        const turn = voicing(a.services, question, new Date(NOW.getTime() + i * gapMs));
        const out = turn.line(line.text, line.kind ?? "answer").text;
        turn.done();
        return out;
      }),
    );

  it("is at most three times in ten answers, never twice running, after one greeting", async () => {
    const said = await run(Array.from({ length: 10 }, () => ({ text: "Nothing today." })));
    const used = said.map((s) => s.includes("Mr. Fool"));
    expect(used.filter(Boolean).length).toBeLessThanOrEqual(3);
    expect(used.some((u, i) => u && used[i + 1])).toBe(false);
    expect(said[0]).toBe("Good morning, Mr. Fool. Nothing today.");
    expect(said.slice(1).join(" ")).not.toContain("Good ");
    expect(said[5]).toBe("Nothing today, Mr. Fool.");
  });

  it("greets again only after ten minutes away", async () => {
    const said = await run([{ text: "Nothing today." }, { text: "Nothing today." }], "x", 11 * 60_000);
    expect(said.every((s) => s.startsWith("Good "))).toBe(true);
  });

  it("is always used for something overdue, but not for nothing overdue", async () => {
    const said = await run([
      { text: "Nothing today." },
      { text: "One thing overdue: report." },
      { text: "Nothing today. Also one is overdue." },
      { text: "Nothing's overdue." },
    ]);
    expect(said[1]).toBe("One thing overdue: report, Mr. Fool.");
    expect(said[2]).toBe("Nothing today, Mr. Fool. Also one is overdue.");
    expect(said[3]).toBe("Nothing's overdue.");
  });

  it("varies the confirmations, never the same twice running", async () => {
    const said = await run(Array.from({ length: 8 }, () => ({ text: "Removed: x.", kind: "confirm" as const })));
    const openings = said.map((s) => OPENINGS.find((o) => s.includes(o))!);
    expect(openings.every(Boolean)).toBe(true);
    expect(openings.some((o, i) => o === openings[i + 1])).toBe(false);
  });

  it("leaves errors and questions about missing details plain", async () => {
    expect(await run([{ text: "Which day and time?", kind: "plain" }])).toEqual(["Which day and time?"]);
  });

  it("sends a spoken form only when it differs from the screen", async () => {
    await inAgent((a) => {
      voicing(a.services, "q", NOW).done();
      const turn = voicing(a.services, "q", NOW);
      expect(turn.line("Call Mom at 17:00.", "answer")).toEqual({ text: expect.stringContaining("17:00"), spoken: expect.stringContaining("at 5") });
    });
  });
});
