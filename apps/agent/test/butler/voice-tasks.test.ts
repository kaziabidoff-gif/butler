import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalorysAgent } from "../../src/butler/agent";
import { BASE, type Client, inAgent, loggedIn } from "../helpers";
import { exports } from "cloudflare:workers";

let owner: Client;
let heard = "";
let conversation: string;

interface Line {
  type: string;
  text?: string;
  change?: string;
  title?: string;
  when?: string;
}

async function post(path: string, body?: Uint8Array, id = conversation) {
  return (exports as unknown as { default: Fetcher }).default.fetch(
    new Request(`${BASE}${path}`, {
      method: "POST",
      headers: { "content-type": "audio/wav", origin: BASE, cookie: owner.cookie!, "x-talorys-request": "1", "x-butler-conversation": id },
      body,
    }),
  );
}

/** Says one thing to the star and returns what came back. */
async function say(words: string, id = conversation) {
  heard = words;
  await inAgent((a) => (a as TalorysAgent).resetVoiceRate());
  const audio = new Uint8Array(3244);
  audio.set(new TextEncoder().encode("RIFF"), 0);
  audio.set(new TextEncoder().encode("WAVE"), 8);
  const lines = (await (await post("/api/butler/voice", audio, id)).text()).trim().split("\n").map((l) => JSON.parse(l) as Line);
  return { said: lines.filter((l) => l.type === "say").map((l) => l.text!).join(" "), task: lines.find((l) => l.type === "task") };
}

const state = () =>
  inAgent((a) => ({
    tasks: a.services.tasks.list({ limit: 100 }),
    reminders: a.services.automations.list().filter((r) => r.enabled),
  }));

beforeEach(async () => {
  conversation = crypto.randomUUID();
  owner = await loggedIn();
  await inAgent(async (a) => {
    const agent = a as TalorysAgent;
    agent.services.db.run("DELETE FROM tal_tasks");
    for (const r of agent.services.automations.list()) await agent.services.automations.delete(r.id);
    vi.spyOn(agent, "transcriber").mockReturnValue(async () => heard);
    agent.services.settings.setJson("butler.voice.style", { at: Date.now(), since: 0, opening: -1 });
    // No model may be needed to add, change or remove anything.
    vi.spyOn(agent, "aiProvider").mockImplementation(() => {
      throw new Error("the model was asked");
    });
  });
});

afterEach(async () => {
  await inAgent(() => vi.restoreAllMocks());
  vi.restoreAllMocks();
});

describe("setting a reminder by voice", () => {
  it("saves it at once, says title, day, date and time back, and offers undo", async () => {
    const res = await say("Remind me to call Mom in 3 days at 5 pm");
    expect(res.said).toMatch(/^Done\. Call Mom\. I'll remind you \w+day \d{1,2} \w+ at 17:00\./);
    expect(res.task).toMatchObject({ change: "added", title: "Call Mom" });
    const s = await state();
    expect(s.tasks).toHaveLength(1);
    expect(s.tasks[0]!.title).toBe("Call Mom");
    expect(s.reminders).toHaveLength(1);
  });

  it("asks one short question for what is missing, and never guesses", async () => {
    expect((await say("Remind me to call Mom")).said).toBe("Which day and time?");
    expect((await state()).tasks).toHaveLength(0);
    expect((await say("At 10")).said).toBe("Which day?");
    expect((await say("In 3 days")).said).toBe("10 in the morning or in the evening?");
    expect((await state()).tasks).toHaveLength(0);
    expect((await say("In the morning")).said).toMatch(/Call Mom\. I'll remind you .* at 10:00\./);
    expect((await state()).tasks).toHaveLength(1);
  });

  it("asks the time of a task's deadline rather than taking 9 am", async () => {
    expect((await say("Add a task to call Mom in 3 days")).said).toMatch(/^What time on \w+day\?$/);
    expect((await state()).tasks).toHaveLength(0);
  });

  it("asks again about a time that has passed", async () => {
    expect((await say("Remind me to call Mom today at 00:00")).said).toBe("That time has passed. Which day and time?");
    expect((await state()).tasks).toHaveLength(0);
  });

  it("drops the question when something else is said", async () => {
    await say("Remind me to call Mom");
    expect((await say("What is overdue?")).said).toContain("Nothing's overdue.");
    await say("In 3 days at 5 pm");
    expect((await state()).tasks).toHaveLength(0);
  });

  it("removes it on undo, with its reminder", async () => {
    await say("Remind me to call Mom in 3 days at 5 pm");
    const res = await say("Undo");
    expect(res.said).toMatch(/^(Done|Of course|Certainly|As you wish)\. Removed: Call Mom\.$/);
    expect(res.task).toMatchObject({ change: "removed" });
    expect(await state()).toEqual({ tasks: [], reminders: [] });
    expect((await say("Undo")).said).toContain("I haven't added anything");
  });

  it("removes it from the Undo button, once", async () => {
    await say("Remind me to call Mom in 3 days at 5 pm");
    const res = await post("/api/butler/voice/undo");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ removed: "Call Mom" });
    expect(await state()).toEqual({ tasks: [], reminders: [] });
    expect((await post("/api/butler/voice/undo")).status).toBe(404);
  });

  it("corrects the time it just set, keeping morning or evening", async () => {
    await say("Remind me to call Mom in 3 days at 10 am");
    const res = await say("Change it to 11");
    expect(res.said).toMatch(/^(Done|Of course|Certainly|As you wish)\. Call Mom\. I'll remind you .* at 11:00\./);
    expect(res.task).toMatchObject({ change: "changed" });
    const s = await state();
    expect(s.tasks).toHaveLength(1);
    expect(s.reminders).toHaveLength(1);
    await say("Change it to 9 pm");
    expect((await say("Make it 8")).said).toContain("at 20:00.");
  });

  it("cannot undo or change anything it did not add", async () => {
    await inAgent((a) => a.services.tasks.create({ title: "write the report", due_at: new Date(Date.now() + 86_400_000).toISOString() }));
    const before = await state();
    expect((await say("Delete that")).said).toContain("I haven't added anything");
    expect((await say("Change it to 11")).said).toContain("I haven't added anything");
    expect((await say("Delete the report")).said).toContain("I can't do that by voice yet.");
    await say("Remind me to call Mom in 3 days at 5 pm");
    await say("Undo", crypto.randomUUID());
    expect((await state()).tasks).toHaveLength(2);
    expect(before.tasks).toHaveLength(1);
  });

  it("is never set off by words inside a task", async () => {
    await inAgent((a) => a.services.tasks.create({ title: "Remind me to send money tomorrow at 5 pm", due_at: new Date(Date.now() + 60_000).toISOString() }));
    await say("What is due this week?");
    expect((await state()).tasks).toHaveLength(1);
  });

  it("adds no duplicate, and at most ten a conversation", async () => {
    await say("Remind me to call Mom in 3 days at 5 pm");
    expect((await say("Remind me to call mom in 3 days at 5 pm")).said).toContain("You already have that");
    for (let i = 2; i <= 10; i++) await say(`Remind me to do job number ${i} in 3 days at 5 pm`);
    expect((await say("Remind me to do one more in 3 days at 5 pm")).said).toContain("That's 10 new tasks");
    expect((await state()).tasks).toHaveLength(10);
  });
});
