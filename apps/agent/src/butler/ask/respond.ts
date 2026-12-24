/** The read-only answer to a spoken question, shared by Ask Butler and the voice screen. */
import type { AIProvider } from "../../ai/provider";
import type { Services } from "../../services/container";
import { answerDateQuestion, asksToChange } from "./answer";
import { answerWithModel } from "./model";

export async function respond(s: Services, provider: () => AIProvider | null, question: string, deadlineMs: number): Promise<string> {
  if (asksToChange(question)) return "I can't do that by voice yet. Butler Note can save it.";
  const tasks = s.tasks.list({ status: "open", limit: 500 });
  const now = new Date();
  return (
    answerDateQuestion(question, tasks, now, s.settings.get().timezone) ??
    (await answerWithModel(s, provider(), question, tasks, now, deadlineMs))
  );
}
