/** Butler's own API for the signed-in app. Access tokens cannot use it. */
import { Hono } from "hono";
import type { AppEnv } from "../api/app";
import { AppError } from "../api/errors";
import type { TalorysAgent } from "./agent";
import { body } from "../api/middleware";
import { headsUpSchema, nextHeadsUp, readHeadsUp, saveHeadsUp } from "./headsup/headsup";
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
