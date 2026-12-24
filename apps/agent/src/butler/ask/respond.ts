/** The answers to a spoken question, shared by Ask Butler and the voice screen. Nothing here writes owner data. */
import type { AIProvider } from "../../ai/provider";
import type { Services } from "../../services/container";
import { createSentences } from "../voice/sentences";
import { answerDateQuestion, asksToChange } from "./answer";
import {
  alreadyAdvises,
  giveBack,
  isTaskQuestion,
  NO_INTERNET,
  needsProfessional,
  needsTheInternet,
  PROFESSIONAL_NOTE,
  takeQuestion,
  type Topic,
} from "./general";
import { answerWithModel, generalAsk, streamWithModel, taskAsk, type Turn } from "./model";
import { plain } from "./speech";

/**
 * Code first. Then a task question goes to the model with the open tasks, and anything else goes
 * with none of them, inside the owner's switch and daily limit.
 */
function plan(s: Services, question: string, earlier: readonly Turn[], onRest?: (rest: string[]) => void) {
  const tasks = s.tasks.list({ status: "open", limit: 500 });
  const now = new Date();
  const before = earlier.at(-1)?.about ?? null;
  const code = asksToChange(question)
    ? "I can't do that by voice yet. Butler Note can save it."
    : answerDateQuestion(question, tasks, now, s.settings.get().timezone, onRest);
  if (code !== null) return { about: "tasks" as const, code, now, tasks };
  if (isTaskQuestion(question, tasks.map((t) => t.title), before)) return { about: "tasks" as const, code: null, now, tasks };
  return { about: "general" as const, code: needsTheInternet(question) ? NO_INTERNET : null, now, tasks };
}

export type Part = { about: Topic } | { whole: string; rest?: string[] } | { piece: string } | { after: string };

/** The lines that go after a general answer: the professional note and the 80 percent notice. */
function* afterwards(question: string, answer: string, notice: string | null): Iterable<Part> {
  if (needsProfessional(question) && !alreadyAdvises(answer)) yield { after: PROFESSIONAL_NOTE };
  if (notice) yield { after: notice };
}

/** For Ask Butler, which gets its whole answer at once. */
export async function respond(s: Services, provider: () => AIProvider | null, question: string, deadlineMs: number, mayUseTitle: boolean): Promise<string> {
  const { about, code, now, tasks } = plan(s, question, []);
  if (code !== null) return code;
  if (about === "tasks") return answerWithModel(s, provider(), taskAsk(s, question, tasks, now, mayUseTitle), deadlineMs);
  const taken = takeQuestion(s, now);
  if ("refused" in taken) return taken.refused;
  const sentences = createSentences();
  const ask = { ...generalAsk(s, question, now, mayUseTitle), onAllowance: () => giveBack(s, now) };
  const text = await answerWithModel(s, provider(), ask, deadlineMs);
  const short = [...sentences.push(plain(text, mayUseTitle)), sentences.rest()].filter(Boolean).slice(0, 3).join(" ");
  return [short, ...[...afterwards(question, short, taken.notice)].map((part) => (part as { after: string }).after)].join(" ");
}

/** For a conversation: the topic first; a code answer arrives whole, a model's in pieces. */
export async function* respondInPieces(
  s: Services,
  provider: () => AIProvider | null,
  question: string,
  deadlineMs: number,
  earlier: readonly Turn[],
  mayUseTitle: boolean,
): AsyncIterable<Part> {
  let rest: string[] | undefined;
  const { about, code, now, tasks } = plan(s, question, earlier, (more) => {
    rest = more;
  });
  yield { about };
  if (code !== null) return yield { whole: code, rest };
  if (about === "tasks") {
    for await (const piece of streamWithModel(s, provider(), taskAsk(s, question, tasks, now, mayUseTitle, earlier), deadlineMs)) yield { piece };
    return;
  }
  const taken = takeQuestion(s, now);
  if ("refused" in taken) return yield { whole: taken.refused };
  const ask = { ...generalAsk(s, question, now, mayUseTitle, earlier), onAllowance: () => giveBack(s, now) };
  let text = "";
  for await (const piece of streamWithModel(s, provider(), ask, deadlineMs)) {
    text += piece;
    yield { piece };
  }
  yield* afterwards(question, text, taken.notice);
}
