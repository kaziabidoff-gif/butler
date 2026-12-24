import { APP_NAME } from "@talorys/shared";
import { OUR_COMMANDS } from "./commands";

/** Messages where the assistant is the one acting. Everywhere else "Talorys" means the app. */
const ASSISTANT_KEYS = new Set([
  "tasks.description", "projects.plan", "projects.noOpenBody", "projects.dialogDescription",
  "today.ask", "today.focusEmptyHint", "today.suggestionStart", "onboarding.reminderTitle",
  "memory.description", "memory.emptyAll", "memory.forgetMessage", "memory.correctExplain", "memory.whatToRemember",
  "chat.composerPlaceholder", "chat.disclaimer", "approval.externalWarning",
  "settings.learnFromConversationsHint", "settings.clearMemoriesHint",
  "webSearch.providerHint", "webSearch.autoWarning",
  "mcp.introLabel", "mcp.introHint", "mcp.toolsGuidance", "mcp.toolNeedsReviewDetail", "mcp.toolPolicyLabel", "mcp.autoWarning",
]);

const RENAMES: readonly (readonly [string, string])[] = [
  ["npx create-talorys@latest reset-password", OUR_COMMANDS.resetPassword],
  ["npx create-talorys@latest update", OUR_COMMANDS.update],
  ["npx create-talorys update", OUR_COMMANDS.update],
  ["your Talorys directory", "the butler repository folder"],
  ["talorys-backup", "butler-backup"],
  ["— talorys", "— butler"],
];

/** Puts our name on upstream's wording without editing every message. */
export function brand(text: string, key?: string): string {
  const renamed = RENAMES.reduce((out, [from, to]) => out.replaceAll(from, to), text);
  return renamed.replaceAll("Talorys", key && ASSISTANT_KEYS.has(key) ? "Butler" : APP_NAME);
}
