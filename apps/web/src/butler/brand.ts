import { OUR_COMMANDS } from "./commands";

const RENAMES: readonly (readonly [string, string])[] = [
  ["npx create-talorys@latest reset-password", OUR_COMMANDS.resetPassword],
  ["npx create-talorys@latest update", OUR_COMMANDS.update],
  ["npx create-talorys update", OUR_COMMANDS.update],
  ["your Talorys directory", "the butler repository folder"],
  ["Talorys", "Butler"],
  ["talorys-backup", "butler-backup"],
  ["— talorys", "— butler"],
];

/** Puts our name on upstream's wording without editing every message. */
export function brand(text: string): string {
  return RENAMES.reduce((out, [from, to]) => out.replaceAll(from, to), text);
}
