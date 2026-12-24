import { OWNER_TITLE } from "@talorys/shared";

const MAX_SPOKEN = 400;
const TITLE_ANYWHERE = /\bmr\.?\s*fool(?:['’]s)?[,.!]?/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const TOKEN = /\b(?:tev|tal)_[\w-]+/g;

/** Plain, short text that can be read aloud: no Markdown, links, ids, tokens or title. */
export function plain(text: string): string {
  let body = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(UUID, "")
    .replace(TOKEN, "")
    .replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, "")
    .replace(/[*_`#>~|{}[\]<]/g, "")
    .replace(TITLE_ANYWHERE, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  if (body.length > MAX_SPOKEN) {
    const cut = body.slice(0, MAX_SPOKEN);
    body = `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "")}.`;
  }
  return body;
}

/** A whole spoken reply, with the title once. */
export const speakable = (text: string): string => `${OWNER_TITLE}. ${plain(text)}`;

export { OWNER_TITLE };
