/** Butler's own API for the signed-in app. Access tokens cannot use it. */
import { Hono } from "hono";
import type { AppEnv } from "../api/app";
import { AppError } from "../api/errors";
import type { TalorysAgent } from "./agent";
import { body } from "../api/middleware";
import { typedSchema, typedTask } from "./dates/typed";
import { generalSchema, readGeneral, saveGeneral, usedToday } from "./ask/general";
import { headsUpSchema, nextHeadsUp, readHeadsUp, saveHeadsUp } from "./headsup/headsup";
import { undo } from "./voice/tasks";
import { handleVoice } from "./voice/voice";

export const butlerRoutes = new Hono<AppEnv>();

butlerRoutes.use("/butler/*", async (c, next) => {
  if (c.get("remote") || !c.get("sessionId")) throw new AppError("FORBIDDEN", "This can only be used from the app.");
  await next();
});

butlerRoutes.get("/butler/heads-up", (c) => {
  const s = c.env.agent.services;
  return c.json({ ...readHeadsUp(s), timezone: s.settings.get().timezone, next_run: nextHeadsUp(s) });
});

butlerRoutes.put("/butler/heads-up", async (c) => {
  const s = c.env.agent.services;
  saveHeadsUp(s, await body(c, headsUpSchema, 1024));
  // The running object is our subclass; the upstream app is typed with its own class.
  await (c.env.agent as TalorysAgent).armHeadsUp();
  return c.json({ ...readHeadsUp(s), timezone: s.settings.get().timezone, next_run: nextHeadsUp(s) });
});

/** The task box, when what was typed asks to be reminded. */
butlerRoutes.post("/butler/typed", async (c) => {
  const s = c.env.agent.services;
  const input = await body(c, typedSchema, 4096);
  if (input.project_id && !s.projects.get(input.project_id)) throw new AppError("NOT_FOUND", "Project not found.");
  return c.json(await typedTask(s, input), 201);
});

/** Settings > Voice: general questions, their daily limit and today's use. */
butlerRoutes.get("/butler/general", (c) => {
  const s = c.env.agent.services;
  return c.json({ ...readGeneral(s), used: usedToday(s) });
});

butlerRoutes.put("/butler/general", async (c) => {
  const s = c.env.agent.services;
  saveGeneral(s, await body(c, generalSchema, 1024));
  return c.json({ ...readGeneral(s), used: usedToday(s) });
});

butlerRoutes.post("/butler/voice", async (c) => {
  const agent = c.env.agent as TalorysAgent;
  return handleVoice(c.req.raw, {
    services: agent.services,
    transcribe: agent.transcriber(),
    provider: () => agent.aiProvider(),
    rate: agent.voiceRate,
    conversations: agent.conversations,
  });
});

/** The Undo button beside a reminder that was just set by voice. */
butlerRoutes.post("/butler/voice/undo", async (c) => {
  const agent = c.env.agent as TalorysAgent;
  const added = agent.conversations.added(c.req.header("x-butler-conversation") ?? "");
  const removed = added ? await undo(agent.services, added) : null;
  if (!removed) throw new AppError("NOT_FOUND", "There's nothing left to undo.");
  return c.json({ removed });
});
