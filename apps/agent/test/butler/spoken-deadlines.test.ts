import { exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toLocalMinute } from "../../src/services/time";
import { BASE, type Client, freshIp, inAgent, loggedIn } from "../helpers";

const TZ = "Asia/Dhaka";
/** Fixed clock, far enough ahead that no real alarm fires. 23 December 2032 is a Thursday. */
const clock = (local: string) => vi.setSystemTime(new Date(`${local}:00+06:00`));

let owner: Client;
let source: { id: string; token: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2032-12-23T10:00");
  owner = await loggedIn();
  await inAgent((a) => a.services.settings.update({ timezone: TZ }));
  const created = await owner.json("/api/events/sources", {
    method: "POST",
    body: { name: `Butler ${crypto.randomUUID()}`, source_type: "ios_shortcuts" },
  });
  source = { id: created.source.id, token: created.credential };
  await owner.json("/api/events/rules", {
    method: "POST",
    body: {
      name: "Notes to tasks",
      source_id: source.id,
      source_type: "ios_shortcuts",
      event_type: "capture.note",
      actions: [{ id: "a1", type: "create_task", title: "{{title}}" }],
    },
  });
});

afterEach(async () => {
  await owner.call(`/api/events/sources/${source.id}`, { method: "DELETE" });
  vi.useRealTimers();
});

async function say(title: string, externalId: string = crypto.randomUUID()): Promise<Response> {
  return (exports as unknown as { default: Fetcher }).default.fetch(
    new Request(`${BASE}/api/events/ingest/${source.id}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${source.token}`, "cf-connecting-ip": freshIp() },
      body: JSON.stringify({ type: "capture.note", external_id: externalId, title }),
    }),
  );
}

const dispatch = () => inAgent((a) => a.runEventDispatcher());

/** What the Butler holds for one title. */
const stateOf = (title: string) =>
  inAgent((a) => {
    const tasks = a.services.tasks.list({ q: title });
    return {
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, due: t.due_at && toLocalMinute(new Date(t.due_at), TZ) })),
      reminders: a.services.automations.list().filter((r) => r.message.includes(title)),
      pushes: a.services.notifications.list().filter((n) => n.body.toLowerCase().includes(title.toLowerCase())),
    };
  });

describe("a spoken deadline", () => {
  it("gives the task a due date, one reminder and a confirmation", async () => {
    expect((await say("report due Friday")).status).toBe(202);
    await dispatch();

    const { tasks, reminders, pushes } = await stateOf("report due Friday");
    expect(tasks).toEqual([expect.objectContaining({ title: "report due Friday", due: "2032-12-24T23:59" })]);
    expect(reminders).toHaveLength(1);
    expect(toLocalMinute(new Date(reminders[0]!.next_run!), TZ)).toBe("2032-12-23T18:00");
    expect(pushes.map((n) => n.body)).toEqual(["Report due Friday. Due Fri 24 Dec, 23:59. Reminder Thu 23 Dec, 18:00."]);
  });

  it("never adds a second reminder for the same event", async () => {
    await say("essay due Monday", "same-note");
    await dispatch();
    expect((await say("essay due Monday", "same-note")).status).toBe(200);
    await dispatch();
    await dispatch();

    const { tasks, reminders, pushes } = await stateOf("essay due Monday");
    expect([tasks.length, reminders.length, pushes.length]).toEqual([1, 1, 1]);
  });

  it("leaves a note without a deadline alone", async () => {
    await say("Email the Sunday class notes");
    await dispatch();

    const { tasks, reminders, pushes } = await stateOf("Email the Sunday class notes");
    expect(tasks).toEqual([expect.objectContaining({ due: null })]);
    expect([reminders.length, pushes.length]).toEqual([0, 0]);
  });

  it("reminds 10 minutes before when the note is due within the hour", async () => {
    clock("2032-12-23T23:30");
    await say("slides due today");
    await dispatch();

    const { tasks, reminders, pushes } = await stateOf("slides due today");
    expect(tasks[0]!.due).toBe("2032-12-23T23:59");
    expect(toLocalMinute(new Date(reminders[0]!.next_run!), TZ)).toBe("2032-12-23T23:49");
    expect(pushes[0]!.body).toContain("Reminder Thu 23 Dec, 23:49.");
  });

  it("dates a note that was processed by the Process pending button", async () => {
    await say("viva due tomorrow");
    await inAgent((a) => a.services.eventDispatcher.processBatch());
    await dispatch();

    expect((await stateOf("viva due tomorrow")).tasks[0]!.due).toBe("2032-12-24T23:59");
  });

  it("does not date old notes", async () => {
    await say("quiz due Friday");
    await inAgent((a) => a.services.eventDispatcher.processBatch());
    clock("2032-12-24T11:00");
    await dispatch();

    expect((await stateOf("quiz due Friday")).tasks[0]!.due).toBeNull();
  });

  it("says the reminder failed, not that its time has passed", async () => {
    await say("lab due Friday");
    await inAgent(async (a) => {
      // Fail for this note only: notes left by earlier tests are swept in the same run.
      const original = a.services.automations.create.bind(a.services.automations);
      const create = vi.spyOn(a.services.automations, "create").mockImplementation(async (input) => {
        if (input.message.startsWith("lab due")) throw new Error("alarm unavailable");
        return original(input);
      });
      await a.runEventDispatcher();
      create.mockRestore();
    });

    const { tasks, pushes } = await stateOf("lab due Friday");
    expect(tasks[0]!.due).toBe("2032-12-24T23:59");
    expect(pushes.map((n) => n.body)).toEqual(["Lab due Friday. Due Fri 24 Dec, 23:59. No reminder: it could not be created."]);
  });

  it("switches off the reminder of a finished task", async () => {
    await say("thesis due Friday");
    await dispatch();
    const before = await stateOf("thesis due Friday");
    await inAgent(async (a) => {
      a.services.tasks.complete(before.tasks[0]!.id);
      const reminder = before.reminders[0]!;
      await a.runAutomation({ automationId: reminder.id }, { id: reminder.schedule_id ?? "" });
    });

    const after = await inAgent((a) => ({
      enabled: a.services.automations.get(before.reminders[0]!.id)?.enabled,
      reminded: a.services.notifications.list().some((n) => n.title === "Reminder" && n.body.includes("thesis")),
    }));
    expect(after).toEqual({ enabled: false, reminded: false });
  });

  it("still delivers the reminder of an open task", async () => {
    await say("poster due Friday");
    await dispatch();
    const reminder = (await stateOf("poster due Friday")).reminders[0]!;
    const schedule = await inAgent((a) => a.services.automations.get(reminder.id)!.schedule_id!);
    clock("2032-12-23T18:00");
    await inAgent((a) => a.runAutomation({ automationId: reminder.id }, { id: schedule }));

    const reminded = await inAgent((a) => a.services.notifications.list().filter((n) => n.title === "Reminder" && n.body.includes("poster")));
    expect(reminded).toHaveLength(1);
  });
});
