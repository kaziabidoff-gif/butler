import { APP_NAME } from "@talorys/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalorysAgent } from "../../src/butler/agent";
import { toLocalMinute } from "../../src/services/time";
import { type Client, client, inAgent, loggedIn } from "../helpers";

const TZ = "Asia/Dhaka";
/** Fixed clock, far enough ahead that no real alarm fires. 23 December 2032 is a Thursday. */
const clock = (local: string) => vi.setSystemTime(new Date(`${local}:00+06:00`));
const at = (local: string) => new Date(`${local}:00+06:00`).toISOString();

let owner: Client;

const put = (body: unknown) => owner.call("/api/butler/heads-up", { method: "PUT", body });
const status = () => owner.json("/api/butler/heads-up");
const schedules = () =>
  inAgent(async (a) => (await a.listSchedules()).filter((s) => s.callback === "runHeadsUp").map((s) => ({ id: s.id, at: toLocalMinute(new Date(s.time * 1000), TZ) })));
const deliver = (id: string, when: string) => inAgent((a) => (a as TalorysAgent).runHeadsUp({ at: when }, { id }));
/** What the SDK does when the alarm rings: run the callback, then drop the one-shot. */
const fire = () =>
  inAgent(async (a) => {
    const [next] = (await a.listSchedules()).filter((s) => s.callback === "runHeadsUp");
    if (!next) return;
    await (a as TalorysAgent).runHeadsUp(next.payload as { at: string }, { id: next.id });
    await a.cancelSchedule(next.id);
  });
const sent = () => inAgent((a) => a.services.notifications.list().filter((n) => n.title === APP_NAME).map((n) => n.body));
const task = (title: string, due: string | null) => inAgent((a) => a.services.tasks.create({ title, due_at: due && at(due) }));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2032-12-23T10:00");
  owner = await loggedIn();
  await inAgent((a) => {
    a.services.settings.update({ timezone: TZ });
    a.services.db.run("DELETE FROM tal_tasks");
    a.services.db.run("DELETE FROM tal_notifications");
    a.services.settings.delete("butler.headsup.sent");
  });
  await put({ enabled: true, time: "21:00" });
});

afterEach(() => vi.useRealTimers());

describe("the schedule", () => {
  it("is on at 21:00 in the owner's timezone, with one alarm", async () => {
    await inAgent((a) => a.services.settings.delete("butler.headsup"));
    expect(await status()).toMatchObject({ enabled: true, time: "21:00", timezone: TZ });
    expect((await schedules()).map((s) => s.at)).toEqual(["2032-12-23T21:00"]);
  });

  it("moves when the time changes and goes when turned off", async () => {
    await put({ enabled: true, time: "19:30" });
    expect((await schedules()).map((s) => s.at)).toEqual(["2032-12-23T19:30"]);
    await put({ enabled: false, time: "19:30" });
    expect(await schedules()).toEqual([]);
    expect(await status()).toMatchObject({ enabled: false, next_run: null });
  });

  it("follows a change of timezone", async () => {
    await owner.call("/api/settings", { method: "PATCH", body: { timezone: "UTC" } });
    // 21:00 UTC is 03:00 the next day in Dhaka.
    expect((await schedules()).map((s) => s.at)).toEqual(["2032-12-24T03:00"]);
  });

  it.each([{ enabled: true, time: "25:00" }, { enabled: "yes", time: "21:00" }, {}])("refuses %j", async (body) => {
    expect((await put(body)).status).toBe(400);
  });

  it("is only for the signed-in owner", async () => {
    expect((await client().call("/api/butler/heads-up")).status).toBe(401);
  });
});

describe("the evening push", () => {
  it("lists tomorrow and what is overdue, then arms the next evening", async () => {
    await task("Finish the report", "2032-12-24T23:59");
    await task("Call the bank", "2032-12-24T14:00");
    await task("Return the library book", "2032-12-21T17:00");
    await task("Next week", "2032-12-30T10:00");
    await task("Someday", null);
    await inAgent((a) => a.services.tasks.complete(a.services.tasks.create({ title: "Done already", due_at: at("2032-12-24T09:00") }).id));
    clock("2032-12-23T21:00");
    await fire();

    expect(await sent()).toEqual(["Mr. Fool, tomorrow: Call the bank at 14:00; Finish the report. Overdue: Return the library book."]);
    expect((await schedules()).map((s) => s.at)).toEqual(["2032-12-24T21:00"]);
  });

  it("says so when only something overdue is left", async () => {
    await task("Return the library book", "2032-12-21T17:00");
    clock("2032-12-23T21:00");
    await fire();
    expect(await sent()).toEqual(["Mr. Fool, tomorrow: nothing is due. Overdue: Return the library book."]);
  });

  it("sends nothing when there is nothing", async () => {
    await task("Next week", "2032-12-30T10:00");
    clock("2032-12-23T21:00");
    await fire();
    expect(await sent()).toEqual([]);
    expect(await schedules()).toHaveLength(1);
  });

  it("never sends the same evening twice, even if the time is moved later", async () => {
    await task("Call the bank", "2032-12-24T14:00");
    clock("2032-12-23T21:00");
    const [first] = await schedules();
    await fire();
    // The same alarm delivered again.
    await deliver(first!.id, at("2032-12-23T21:00"));
    await put({ enabled: true, time: "22:00" });
    clock("2032-12-23T22:00");
    await fire();
    expect(await sent()).toHaveLength(1);
  });

  it("sends the next evening again", async () => {
    await task("Return the library book", "2032-12-21T17:00");
    clock("2032-12-23T21:00");
    await fire();
    clock("2032-12-24T21:00");
    await fire();
    expect(await sent()).toHaveLength(2);
  });

  it("sends nothing if the alarm only runs after midnight", async () => {
    await task("Call the bank", "2032-12-24T14:00");
    clock("2032-12-24T00:10");
    await fire();
    expect(await sent()).toEqual([]);
    expect((await schedules()).map((s) => s.at)).toEqual(["2032-12-24T21:00"]);
  });

  it("stays short enough for a phone notification", async () => {
    for (let i = 0; i < 8; i++) {
      await task(`A very long task title that goes on and on, number ${i}`, "2032-12-24T10:00");
      await task(`Another very long overdue task title, number ${i}`, "2032-12-20T10:00");
    }
    clock("2032-12-23T21:00");
    await fire();
    const [body] = await sent();
    expect(body!.length).toBeLessThanOrEqual(240);
    expect(body).toContain("and 5 more. Overdue:");
  });

  it("includes what is due later the same night, first", async () => {
    await task("Submit the form", "2032-12-23T23:00");
    await task("Water the plants", "2032-12-23T23:59");
    await task("Call the bank", "2032-12-24T14:00");
    await task("Return the library book", "2032-12-21T17:00");
    clock("2032-12-23T21:00");
    await fire();
    expect(await sent()).toEqual([
      "Mr. Fool, tonight: Submit the form at 23:00; Water the plants. Tomorrow: Call the bank at 14:00. Overdue: Return the library book.",
    ]);
  });

  it("is sent for something due tonight alone", async () => {
    await task("Submit the form", "2032-12-23T23:00");
    clock("2032-12-23T21:00");
    await fire();
    expect(await sent()).toEqual(["Mr. Fool, tonight: Submit the form at 23:00. Tomorrow: nothing is due."]);
  });

  it("stays short with all three lists full", async () => {
    for (let i = 0; i < 8; i++) {
      await task(`A very long task title that goes on and on, number ${i}`, "2032-12-23T23:00");
      await task(`A very long task title that goes on and on, number ${i}`, "2032-12-24T10:00");
      await task(`Another very long overdue task title, number ${i}`, "2032-12-20T10:00");
    }
    clock("2032-12-23T21:00");
    await fire();
    const [body] = await sent();
    expect(body!.length).toBeLessThanOrEqual(240);
    expect(body).toMatch(/tonight: .*Tomorrow: .*Overdue: .*more\./);
  });

});
