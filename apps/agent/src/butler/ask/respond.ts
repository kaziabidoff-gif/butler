/** The read-only answers to a spoken question, shared by Ask Butler and the voice screen. */
import type { AIProvider } from "../../ai/provider";
import type { Services } from "../../services/container";
import { answerDateQuestion, asksToChange } from "./answer";
import { answerWithModel, streamWithModel, type Turn } from "./model";

/** The answer when code alone can give it, with what a model would need when it cannot. */
function byCode(s: Services, question: string) {
  const tasks = s.tasks.list({ status: "open", limit: 500 });
  const now = new Date();
  const answer = asksToChange(question)
    ? "I can't do that by voice yet. Butler Note can save it."
    : answerDateQuestion(question, tasks, now, s.settings.get().timezone);
  return { answer, tasks, now };
}

export async function respond(s: Services, provider: () => AIProvider | null, question: string, deadlineMs: number): Promise<string> {
  const { answer, tasks, now } = byCode(s, question);
  return answer ?? (await answerWithModel(s, provider(), question, tasks, now, deadlineMs));
}

/** For a conversation: a code answer arrives whole, a model's in pieces. */
export async function* respondInPieces(
  s: Services,
  provider: () => AIProvider | null,
  question: string,
  deadlineMs: number,
  earlier: readonly Turn[],
): AsyncIterable<{ whole: string } | { piece: string }> {
  const { answer, tasks, now } = byCode(s, question);
  if (answer !== null) return yield { whole: answer };
  for await (const piece of streamWithModel(s, provider(), question, tasks, now, deadlineMs, earlier)) yield { piece };
}
