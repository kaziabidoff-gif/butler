import { exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalorysAgent } from "../../src/butler/agent";
import { reminderTime } from "../../src/butler/dates/reminder";
import { toLocalMinute } from "../../src/services/time";
import { BASE, type Client, freshIp, inAgent, loggedIn } from "../helpers";

const TZ = "Asia/Dhaka";
const at = (local: string) => new Date(`${local}:00+06:00`);
/** Fixed clock. 23 December 2032 is a Thursday. */
const clock = (local: string) => vi.setSystemTime(at(local));

let owner: Client;
let heard = "";
let conversation: string;
let source: { id: string; token: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2032-12-23T10:00");
  conversation = crypto.randomUUID();
  // One sign-in: many at the same frozen moment push each other out.
  owner ??= await loggedIn();
  await inAgent(async (a) => {
    const agent = a as TalorysAgent;
    agent.services.settings.update({ timezone: TZ });
    agent.services.db.run("DELETE FROM tal_tasks");
    for (const r of agent.services.automations.list()) await agent.services.automations.delete(r.id);
    vi.spyOn(agent, "transcriber").mockReturnValue(async () => heard);
    vi.spyOn(agent, "aiProvider").mockImplementation(() => {
      throw new Error("the model was asked");
    });
    agent.services.settings.setJson("butler.voice.style", { at: Date.now(), since: 0, opening: -1 });
  });
});

afterEach(async () => {
  await inAgent(() => vi.restoreAllMocks());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function say(words: string) {
  heard = words;
  await inAgent((a) => (a as TalorysAgent).resetVoiceRate());
  const audio = new Uint8Array(3244);
  audio.set(new TextEncoder().encode("RIFF"), 0);
  audio.set(new TextEncoder().encode("WAVE"), 8);
  const res = await (exports as unknown as { default: Fetcher }).default.fetch(
    new Request(`${BASE}/api/butler/voice`, {
      method: "POST",
      headers: { "content-type": "audio/wav", origin: BASE, cookie: owner.cookie!, "x-talorys-request": "1", "x-butler-conversation": conversation },
      body: audio,
    }),
  );
  const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as { type: string; text?: string; spoken?: string });
  const said = lines.filter((l) => l.type === "say");
  return { shown: said.map((l) => l.text).join(" "), spoken: said.map((l) => l.spoken ?? l.text).join(" ") };
}

/** Every task with its due time and its reminder time, both local. */
const saved = () =>
  inAgent((a) => {
    const reminders = a.services.automations.list().filter((r) => r.enabled);
    return a.services.tasks.list({ limit: 100 }).map((t) => {
      const mine = reminders.filter((r) => r.message === t.title || r.message.startsWith(`${t.title} (`));
      return {
        title: t.title,
        due: t.due_at && toLocalMinute(new Date(t.due_at), TZ),
        remind: mine.map((r) => toLocalMinute(new Date(r.next_run!), TZ)).join(","),
      };
    });
  });

describe("by voice", () => {
  it("reminds at exactly the time said", async () => {
    const res = await say("Remind me to call Mom tomorrow at 5 pm");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-24T17:00", remind: "2032-12-24T17:00" }]);
    expect(res.spoken).toBe("Done. Call Mom. I'll remind you tomorrow at 5.");
  });

  it("reminds in twenty minutes, within the hour", async () => {
    await say("Remind me in 20 minutes");
    expect(await saved()).toEqual([{ title: "Reminder", due: "2032-12-23T10:20", remind: "2032-12-23T10:20" }]);
    await say("Remind me to check the oven in half an hour");
    expect(await saved()).toContainEqual({ title: "Check the oven", due: "2032-12-23T10:30", remind: "2032-12-23T10:30" });
  });

  it.each([
    "The demo is on Sunday, remind me on Saturday",
    "The demo is on Sunday remind me on Saturday.",
    "Remind me on Saturday that the demo is on Sunday",
    "Remind me on Saturday, the demo is on Sunday",
  ])("never swaps two dates: %s", async (words) => {
    await say(words);
    expect(await saved()).toEqual([{ title: "Demo", due: "2032-12-26T23:59", remind: "2032-12-25T09:00" }]);
  });

  it("asks when it cannot tell two days apart", async () => {
    expect((await say("Remind me to call Mom on Saturday about the demo on Sunday")).shown).toBe("Which day should I remind you?");
    expect(await saved()).toEqual([]);
  });

  it("uses 9 am for a day with no time, and asks once that has passed", async () => {
    await say("Remind me to call Mom on Saturday");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-25T09:00", remind: "2032-12-25T09:00" }]);
    expect((await say("Remind me to water the plants today")).shown).toBe("9 in the morning has passed today. What time?");
    expect(await saved()).toHaveLength(1);
    await say("At 3 pm");
    expect(await saved()).toContainEqual({ title: "Water the plants", due: "2032-12-23T15:00", remind: "2032-12-23T15:00" });
  });

  it("changes only the reminder on 'remind me at 4 instead'", async () => {
    await say("The demo is on Sunday, remind me on Saturday at 5 pm");
    const res = await say("Remind me at 4 instead");
    expect(await saved()).toEqual([{ title: "Demo", due: "2032-12-26T23:59", remind: "2032-12-25T16:00" }]);
    expect(res.spoken).toContain("Demo. I'll remind you Saturday at 4.");
  });

  it("keeps the due time when a plain reminder is moved", async () => {
    await say("Remind me to call Mom tomorrow at 5 pm");
    await say("Remind me at 4 instead");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-24T17:00", remind: "2032-12-24T16:00" }]);
  });

  it("knows midnight ends the day", async () => {
    const res = await say("Remind me to lock up tonight at midnight");
    expect(await saved()).toEqual([{ title: "Lock up", due: "2032-12-24T00:00", remind: "2032-12-24T00:00" }]);
    expect(res.spoken).toContain("today at midnight");
    await say("Remind me to sleep tomorrow at midnight");
    expect(await saved()).toContainEqual({ title: "Sleep", due: "2032-12-25T00:00", remind: "2032-12-25T00:00" });
  });

  it("takes tomorrow and twenty minutes from Bangladesh time", async () => {
    clock("2032-12-23T23:50");
    await say("Remind me in 20 minutes");
    expect(await saved()).toEqual([{ title: "Reminder", due: "2032-12-24T00:10", remind: "2032-12-24T00:10" }]);
    // Just past midnight in Dhaka is still the day before in UTC.
    clock("2032-12-24T00:30");
    conversation = crypto.randomUUID();
    await say("Remind me to call Mom tomorrow at 5 pm");
    expect(await saved()).toContainEqual({ title: "Call Mom", due: "2032-12-25T17:00", remind: "2032-12-25T17:00" });
  });

  it("leaves reminders that already exist alone", async () => {
    await say("Remind me to call Mom tomorrow at 5 pm");
    const before = await saved();
    conversation = crypto.randomUUID();
    await say("Remind me at 4 instead");
    expect(await saved()).toEqual(before);
  });
});

describe("a deadline with no reminder time", () => {
  const due = at("2032-12-24T10:00");
  const when = (now: string) => {
    const found = reminderTime(due, at(now), TZ);
    return found && toLocalMinute(found, TZ);
  };

  it("keeps the current rule", () => {
    expect(when("2032-12-23T10:00")).toBe("2032-12-23T18:00");
    expect(when("2032-12-23T20:00")).toBe("2032-12-24T09:00");
  });

  it("reminds 10 minutes before when due within the hour, or straight away", () => {
    expect(when("2032-12-24T09:30")).toBe("2032-12-24T09:50");
    expect(when("2032-12-24T09:55")).toBe("2032-12-24T09:56");
    expect(when("2032-12-24T10:00")).toBe(null);
  });
});

describe("typed in the task box", () => {
  const type = (title: string, day?: string) => owner.call("/api/butler/typed", { method: "POST", body: { title, day } });

  it("reminds at the time typed and says so", async () => {
    const res = await type("Remind me to call Mom tomorrow at 5 pm");
    expect(res.status).toBe(201);
    expect(((await res.json()) as { say: string }).say).toBe("Call Mom. I'll remind you tomorrow at 5.");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-24T17:00", remind: "2032-12-24T17:00" }]);
  });

  it("takes the day from the chosen chip when none is typed", async () => {
    await type("Remind me to call Mom at 5 pm", "2032-12-24");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-24T17:00", remind: "2032-12-24T17:00" }]);
  });

  it("asks for what is missing and saves nothing", async () => {
    const res = await type("Remind me to call Mom today");
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await res.text()).toContain("9 in the morning has passed today. What time?");
    expect(await saved()).toEqual([]);
  });
});

describe("in a Butler Note", () => {
  beforeEach(async () => {
    const created = await owner.json("/api/events/sources", { method: "POST", body: { name: `Butler ${crypto.randomUUID()}`, source_type: "ios_shortcuts" } });
    expect(JSON.stringify(created)).toContain('"source"');
    source = { id: created.source.id, token: created.credential };
    await owner.json("/api/events/rules", {
      method: "POST",
      body: { name: "Notes to tasks", source_id: source.id, source_type: "ios_shortcuts", event_type: "capture.note", actions: [{ id: "a1", type: "create_task", title: "{{title}}" }] },
    });
  });
  afterEach(async () => {
    await owner.call(`/api/events/sources/${source.id}`, { method: "DELETE" });
  });

  async function note(title: string) {
    await (exports as unknown as { default: Fetcher }).default.fetch(
      new Request(`${BASE}/api/events/ingest/${source.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${source.token}`, "cf-connecting-ip": freshIp() },
        body: JSON.stringify({ type: "capture.note", external_id: crypto.randomUUID(), title }),
      }),
    );
    await inAgent((a) => a.runEventDispatcher());
  }
  const pushes = () => inAgent((a) => a.services.notifications.list().map((n) => n.body));

  it("reminds at the time said", async () => {
    await note("Remind me to call Mom tomorrow at 5 pm");
    expect(await saved()).toEqual([{ title: "Call Mom", due: "2032-12-24T17:00", remind: "2032-12-24T17:00" }]);
    expect(await pushes()).toContain("Call Mom. I'll remind you tomorrow at 5.");
  });

  it("keeps the two dates apart", async () => {
    await note("The demo is on Sunday, remind me on Saturday");
    expect(await saved()).toEqual([{ title: "Demo", due: "2032-12-26T23:59", remind: "2032-12-25T09:00" }]);
  });

  it("reminds 10 minutes before an exam that is within the hour", async () => {
    clock("2032-12-24T09:30");
    await note("Exam on Friday at 10 am");
    expect(await saved()).toEqual([{ title: "Exam on Friday at 10 am", due: "2032-12-24T10:00", remind: "2032-12-24T09:50" }]);
  });

  // A limit since task 002, kept: an hour with no am or pm is not guessed.
  it("takes an exam 'at 10', with no am or pm, as due by the end of the day", async () => {
    await note("Exam on Friday at 10");
    expect((await saved())[0]).toMatchObject({ due: "2032-12-24T23:59", remind: "2032-12-23T18:00" });
  });

  it("asks for a time when 9 am has gone", async () => {
    await note("Remind me to call Mom today");
    expect(await pushes()).toContain("Call Mom. 9 in the morning has passed today. What time? No reminder is set yet.");
    expect((await saved())[0]!.remind).toBe("");
  });
});
