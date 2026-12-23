/**
 * POST /api/butler/ask/<sourceId>: a shortcut asks about open tasks and gets speakable text back.
 * Read-only by construction: nothing here writes owner data. Questions are never logged or stored.
 */
import { z } from "zod";
import type { AIProvider } from "../../ai/provider";
import { AppError } from "../../api/errors";
import { clientId } from "../../api/middleware";
import type { EventSourceRow } from "../../db/repositories/event-sources";
import { EventAuthThrottler, verifyEventBearerToken } from "../../events/authentication";
import { readRawBodyLimited } from "../../events/normalization";
import type { Services } from "../../services/container";
import { answerDateQuestion, asksToChange } from "./answer";
import { ANSWER_DEADLINE_MS, answerWithModel } from "./model";
import { speakable } from "./speech";

/** A source may ask only if this is the one event type it allows. */
export const ASK_EVENT_TYPE = "butler.ask";
export const ASK_PATH = /^\/api\/butler\/ask\/([^/]+)\/?$/;
const MAX_BODY_BYTES = 2048;
const MAX_PER_MINUTE = 10;

const questionSchema = z.object({ question: z.string().trim().min(1).max(500) }).strict();

/** Failed-token and per-source limits, held in memory like the upstream ones. */
export class AskGuard {
  readonly failures = new EventAuthThrottler();
  private readonly windows = new Map<string, { start: number; count: number }>();

  withinRate(sourceId: string, nowMs = Date.now()): boolean {
    let window = this.windows.get(sourceId);
    if (!window || nowMs - window.start >= 60_000) {
      window = { start: nowMs, count: 0 };
      this.windows.set(sourceId, window);
    }
    return ++window.count <= MAX_PER_MINUTE;
  }
}

export interface AskDeps {
  services: Services;
  provider: () => AIProvider | null;
  sessionSecret: string | undefined;
  guard: AskGuard;
}

function reply(status: number, text: string): Response {
  return new Response(speakable(text), {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

const notYou = () => reply(401, "I can't check that this is you. Check the Ask Butler token.");
const notAllowed = () => reply(403, "This shortcut isn't allowed to ask questions.");

function mayAsk(row: EventSourceRow): boolean {
  if (row.enabled !== 1 || row.source_type !== "ios_shortcuts") return false;
  try {
    const allowed: unknown = JSON.parse(row.allowed_event_types);
    return Array.isArray(allowed) && allowed.length === 1 && allowed[0] === ASK_EVENT_TYPE;
  } catch {
    return false;
  }
}

export async function handleAsk(request: Request, sourceId: string, deps: AskDeps): Promise<Response> {
  const started = Date.now();
  try {
    if (request.method !== "POST") return reply(405, "I can only take a spoken question.");
    const { services: s, guard } = deps;
    const client = clientId({ req: { header: (name: string) => request.headers.get(name) ?? undefined } } as never);
    try {
      guard.failures.assertAllowed(client);
    } catch {
      return reply(429, "Too many failed tries. Wait a few minutes.");
    }

    const row = s.eventSourcesRepo.getRow(sourceId);
    const authenticated =
      row !== null &&
      (await verifyEventBearerToken(deps.sessionSecret, row.id, row.credential_hash, request.headers.get("authorization")));
    if (!row || !authenticated) {
      guard.failures.recordFailure(client);
      return notYou();
    }
    if (!mayAsk(row)) return notAllowed();
    if (!guard.withinRate(row.id)) return reply(429, "Too many questions at once. Try again in a minute.");

    let question: string;
    try {
      const raw = await readRawBodyLimited(request, MAX_BODY_BYTES);
      question = questionSchema.parse(JSON.parse(new TextDecoder().decode(raw))).question;
    } catch {
      return reply(400, "I didn't catch a short question. Please try again.");
    }

    // The source may have been rotated, disabled or changed while the request was being read.
    const current = s.eventSourcesRepo.getRow(sourceId);
    if (!current || current.credential_revision !== row.credential_revision) return notYou();
    if (!mayAsk(current)) return notAllowed();

    if (asksToChange(question)) return reply(200, "I can't do that by voice yet. Butler Note can save it.");

    const tasks = s.tasks.list({ status: "open", limit: 500 });
    const now = new Date();
    const answer =
      answerDateQuestion(question, tasks, now, s.settings.get().timezone) ??
      (await answerWithModel(s, deps.provider(), question, tasks, now, ANSWER_DEADLINE_MS - (Date.now() - started)));
    return reply(200, answer);
  } catch (error) {
    console.error("butler.ask.failed", error instanceof AppError ? error.code : "unexpected");
    return reply(500, "Something went wrong, so I couldn't answer.");
  }
}
