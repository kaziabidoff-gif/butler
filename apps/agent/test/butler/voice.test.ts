import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalorysAgent } from "../../src/butler/agent";
import { BASE, type Client, client, inAgent, loggedIn } from "../helpers";
import { exports } from "cloudflare:workers";

let owner: Client;
let heard: () => Promise<string>;
let uploads: Uint8Array[];
let logged: unknown[][];

/** A tiny, valid WAV header followed by `extra` bytes. */
function wav(extra = 3200): Uint8Array {
  const bytes = new Uint8Array(44 + extra);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WAVE"), 8);
  return bytes;
}

async function send(audio: Uint8Array, opts: { cookie?: string | null; type?: string; csrf?: boolean; bearer?: string } = {}) {
  const res = await (exports as unknown as { default: Fetcher }).default.fetch(
    new Request(`${BASE}/api/butler/voice`, {
      method: "POST",
      headers: {
        "content-type": opts.type ?? "audio/wav",
        origin: BASE,
        ...(opts.csrf === false ? {} : { "x-talorys-request": "1" }),
        ...(opts.cookie === null ? {} : { cookie: opts.cookie ?? owner.cookie! }),
        ...(opts.bearer ? { authorization: `Bearer ${opts.bearer}` } : {}),
      },
      body: audio,
    }),
  );
  return { status: res.status, body: (await res.json()) as { heard?: string; answer?: string; error?: { code: string; message: string } } };
}

beforeEach(async () => {
  uploads = [];
  logged = [];
  heard = async () => " What is overdue? ";
  owner = await loggedIn();
  await inAgent((a) => {
    const agent = a as TalorysAgent;
    agent.services.db.run("DELETE FROM tal_tasks");
    agent.services.db.run("DELETE FROM tal_notes");
    agent.services.tasks.create({ title: "write the report", due_at: new Date(Date.now() - 3_600_000).toISOString() });
    agent.resetVoiceRate();
    vi.spyOn(agent, "transcriber").mockReturnValue(async (audio) => {
      uploads.push(audio);
      return heard();
    });
  });
  for (const method of ["log", "info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
});

afterEach(async () => {
  await inAgent(() => vi.restoreAllMocks());
  vi.restoreAllMocks();
});

const counts = () =>
  inAgent((a) => ({
    tasks: a.services.tasks.list({ limit: 100 }).length,
    notes: a.services.db.all("SELECT id FROM tal_notes").length,
    messages: a.services.db.all("SELECT id FROM tal_messages").length,
  }));

describe("talking to the star", () => {
  it("answers from the open tasks and shows what it heard", async () => {
    const res = await send(wav());
    expect(res.status).toBe(200);
    expect(res.body.heard).toBe("What is overdue?");
    expect(res.body.answer).toMatch(/^Mr\. Fool\. 1 task overdue: write the report/);
    expect(uploads[0]).toEqual(wav());
  });

  it("cannot change anything", async () => {
    heard = async () => "Add a task to buy milk";
    const before = await counts();
    const res = await send(wav());
    expect(res.body.answer).toContain("I can't do that by voice yet.");
    expect(await counts()).toEqual(before);
  });

  it("answers nothing when no words were heard", async () => {
    heard = async () => "   ";
    expect((await send(wav())).body).toEqual({ heard: "", answer: "" });
  });

  it("is only for the signed-in app", async () => {
    expect((await send(wav(), { cookie: null })).status).toBe(401);
    expect((await send(wav(), { csrf: false })).status).toBe(403);
    const token = (await owner.json("/api/remote/tokens", { method: "POST", body: { name: "script", scope: "write" } })).token as string | undefined;
    if (token) expect((await send(wav(), { cookie: null, bearer: token })).status).toBe(403);
    expect((await client().call("/api/butler/voice", { method: "POST", body: {} })).status).toBe(401);
    expect(uploads).toEqual([]);
  });

  it("refuses audio that is too big, or not the WAV the app sends", async () => {
    expect((await send(wav(1_200_000))).status).toBe(400);
    expect((await send(new Uint8Array(500))).status).toBe(400);
    expect((await send(wav(), { type: "application/json" })).status).toBe(400);
    expect(uploads).toEqual([]);
  });

  it("allows six a minute", async () => {
    const statuses = [];
    for (let i = 0; i < 7; i++) statuses.push((await send(wav())).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);
  });

  it("says when voice is unavailable or fails, and logs neither sound nor words", async () => {
    heard = async () => {
      throw new Error("secret words in an error");
    };
    const failed = await send(wav());
    expect(failed.status).toBe(503);
    expect(failed.body.error!.message).not.toContain("secret");
    heard = async () => "what is overdue";
    await send(wav());
    expect(JSON.stringify(logged)).not.toMatch(/secret words|what is overdue|RIFF|report/);
    await inAgent((a) => vi.spyOn(a as TalorysAgent, "transcriber").mockReturnValue(null));
    expect((await send(wav())).status).toBe(503);
  });
});
