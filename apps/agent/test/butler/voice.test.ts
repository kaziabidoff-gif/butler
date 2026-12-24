import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalorysAgent } from "../../src/butler/agent";
import { BASE, type Client, client, inAgent, loggedIn } from "../helpers";
import { exports } from "cloudflare:workers";

let owner: Client;
let heard: () => Promise<string>;
let uploads: Uint8Array[];
let logged: unknown[][];
let conversation: string;

/** A tiny, valid WAV header followed by `extra` bytes. */
function wav(extra = 3200): Uint8Array {
  const bytes = new Uint8Array(44 + extra);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WAVE"), 8);
  return bytes;
}

interface Body {
  heard?: string;
  answer?: string;
  says: string[];
  end?: boolean;
  error?: { code: string; message: string };
}

/** Reads the answer back from the stream of lines, or the error from a JSON reply. */
async function read(res: Response): Promise<Body> {
  const text = await res.text();
  if (res.headers.get("content-type")?.startsWith("application/json")) return { says: [], ...(JSON.parse(text) as object) };
  const lines = text.trim().split("\n").map((line) => JSON.parse(line) as { type: string; heard?: string; text?: string });
  expect(lines.at(-1)!.type).toBe("done");
  const says = lines.filter((l) => l.type === "say").map((l) => l.text!);
  return { heard: lines.find((l) => l.type === "heard")!.heard, says, answer: says.join(" "), end: lines.some((l) => l.type === "end") };
}

async function send(audio: Uint8Array, opts: { cookie?: string | null; type?: string; csrf?: boolean; bearer?: string; id?: string | null } = {}) {
  const res = await (exports as unknown as { default: Fetcher }).default.fetch(
    new Request(`${BASE}/api/butler/voice`, {
      method: "POST",
      headers: {
        "content-type": opts.type ?? "audio/wav",
        origin: BASE,
        ...(opts.id === null ? {} : { "x-butler-conversation": opts.id ?? conversation }),
        ...(opts.csrf === false ? {} : { "x-talorys-request": "1" }),
        ...(opts.cookie === null ? {} : { cookie: opts.cookie ?? owner.cookie! }),
        ...(opts.bearer ? { authorization: `Bearer ${opts.bearer}` } : {}),
      },
      body: audio,
    }),
  );
  return { status: res.status, body: await read(res) };
}

beforeEach(async () => {
  uploads = [];
  logged = [];
  conversation = crypto.randomUUID();
  heard = async () => " What is overdue? ";
  owner = await loggedIn();
  await inAgent((a) => {
    const agent = a as TalorysAgent;
    agent.services.db.run("DELETE FROM tal_tasks");
    agent.services.db.run("DELETE FROM tal_notes");
    agent.services.tasks.create({ title: "write the report", due_at: new Date(Date.now() - 3_600_000).toISOString() });
    agent.resetVoiceRate();
    agent.services.settings.setJson("butler.voice.style", { at: Date.now(), since: 0, opening: -1 });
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
    expect(res.body.answer).toMatch(/^One thing overdue: write the report.*Mr\. Fool\./);
    expect(uploads[0]).toEqual(wav());
  });

  it("cannot change anything", async () => {
    heard = async () => "Delete the report";
    const before = await counts();
    const res = await send(wav());
    expect(res.body.answer).toContain("I can't do that by voice yet.");
    expect(await counts()).toEqual(before);
  });

  it("answers nothing when no words were heard", async () => {
    heard = async () => "   ";
    expect((await send(wav())).body).toMatchObject({ heard: "", says: [] });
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

  it("allows fifteen a minute", async () => {
    const statuses = [];
    for (let i = 0; i < 16; i++) statuses.push((await send(wav())).status);
    expect(statuses).toEqual([...Array(15).fill(200), 429]);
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

/** Noon UTC, so many days from today. */
const inDays = (days: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days, 12)).toISOString();
};

/** A model that streams the given pieces and remembers what it was asked. */
async function model(pieces: string[]) {
  const asked: { system: string; content: string }[] = [];
  await inAgent((a) => {
    vi.spyOn(a as TalorysAgent, "aiProvider").mockReturnValue({
      id: "fake",
      model: "fake",
      billable: false,
      generate: async () => {
        throw new Error("not used");
      },
      generateWithTools: async function* () {},
      stream: async function* (req: { system: string; messages: { content: string }[] }) {
        asked.push({ system: req.system, content: req.messages.map((m) => m.content).join("\n") });
        for (const delta of pieces) yield { type: "text" as const, delta };
      },
    });
  });
  return asked;
}

describe("a long list", () => {
  beforeEach(async () => {
    await inAgent((a) => {
      a.services.db.run("DELETE FROM tal_tasks");
      for (let i = 1; i <= 5; i++) a.services.tasks.create({ title: `thing ${i}`, due_at: inDays(1) });
    });
    heard = async () => "What is due tomorrow?";
  });

  it("reads three, then the rest when asked", async () => {
    expect((await send(wav())).body.answer).toMatch(/^5 things tomorrow: (thing \d at 12:00; ){2}thing \d at 12:00\. Want the rest\?$/);
    heard = async () => "Yes please.";
    expect((await send(wav())).body.answer).toMatch(/^thing \d at 12:00; thing \d at 12:00\.$/);
  });

  it("leaves it when the answer is no", async () => {
    await send(wav());
    heard = async () => "No thanks.";
    expect((await send(wav())).body.answer).toBe("All right.");
  });
});

describe("ending a conversation", () => {
  it.each(["That's all.", "Stop.", "Goodbye!", "Okay, that is all, thank you.", "Good bye"])("ends on %j", async (words) => {
    heard = async () => words;
    expect((await send(wav())).body).toMatchObject({ end: true, says: ["Goodbye, Mr. Fool."] });
  });

  it.each(["Thank you.", "you", "Thanks for watching!"])("ignores %j, which silence can produce", async (words) => {
    heard = async () => words;
    expect((await send(wav())).body).toMatchObject({ heard: "", end: false, says: [] });
  });

  it("does not end on a question that mentions stopping", async () => {
    heard = async () => "What is due before the bus stop opens today?";
    await model(["Nothing."]);
    expect((await send(wav())).body.end).toBe(false);
  });

  it("closes a conversation after ten minutes", async () => {
    await inAgent((a) => (a as TalorysAgent).conversations.open(conversation, Date.now() - 10 * 60_000 - 1));
    const res = await send(wav());
    expect(res.status).toBe(429);
    expect(res.body.error!.message).toContain("10 minutes");
    expect(uploads).toEqual([]);
  });

  it("needs a conversation id", async () => {
    expect((await send(wav(), { id: null })).status).toBe(400);
    expect((await send(wav(), { id: "nonsense" })).status).toBe(400);
  });
});

describe("follow-up questions", () => {
  beforeEach(async () => {
    await inAgent((a) => {
      a.services.settings.update({ timezone: "UTC" });
      a.services.tasks.create({ title: "call the bank", due_at: inDays(1) });
    });
  });

  it.each(["And tomorrow?", "What about tomorrow?", "So, how about tomorrow then?"])("answers %j by code", async (words) => {
    const asked = await model(["A model should not be needed."]);
    heard = async () => words;
    expect((await send(wav())).body.answer).toBe("One thing tomorrow: call the bank at 12:00.");
    expect(asked).toEqual([]);
  });

  it("gives the model the earlier turns of this conversation only", async () => {
    const asked = await model(["It is the report."]);
    heard = async () => "Which one is the most urgent?";
    await send(wav());
    heard = async () => "Why that one?";
    await send(wav());
    expect(asked[1]!.content).toContain("Which one is the most urgent?");
    expect(asked[1]!.content).toContain("It is the report.");
    conversation = crypto.randomUUID();
    await send(wav());
    expect(asked[2]!.content).not.toContain("most urgent");
    expect(asked[0]!.system).toContain("one or two short sentences");
  });

  it("keeps six turns and writes none of them down", async () => {
    const asked = await model(["Fine."]);
    const before = await counts();
    await inAgent((a) => (a as TalorysAgent).resetVoiceRate());
    for (let i = 1; i <= 8; i++) {
      await inAgent((a) => (a as TalorysAgent).resetVoiceRate());
      heard = async () => `question number ${i}`;
      await send(wav());
    }
    expect(asked[7]!.content).not.toContain("question number 1\"");
    expect(asked[7]!.content).toContain("question number 2");
    expect(await counts()).toEqual(before);
    const stored = await inAgent((a) => JSON.stringify(a.services.db.all("SELECT * FROM tal_settings")));
    expect(stored).not.toContain("question number");
  });
});

describe("speaking the first sentence early", () => {
  it("sends one sentence at a time, at most two, with the title once", async () => {
    await model(["The report is due", " first, at 3.30 p.m. today, Mr. Fool. Then the", " bank. A third sentence. "]);
    heard = async () => "what should I do first";
    expect((await send(wav())).body.says).toEqual(["The report is due first, at 3.30 p.m. today,", "Then the bank."]);
  });

  it("says something when the model says nothing", async () => {
    await model([]);
    heard = async () => "what should I do first";
    expect((await send(wav())).body.answer).toContain("I don't have an answer.");
  });
});
