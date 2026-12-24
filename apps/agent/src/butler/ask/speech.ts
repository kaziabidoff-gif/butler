import { OWNER_TITLE } from "@talorys/shared";

const MAX_SPOKEN = 400;
const TITLE_ANYWHERE = /\bmr\.?\s*fool(?:['’]s)?[,.!]?/gi;
const TITLE_FIRST = /^\s*mr\.?\s*fool\b[,.!:]?\s*/i;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const TOKEN = /\b(?:tev|tal)_[\w-]+/g;

/**
 * Plain, short text that can be read aloud: no Markdown, links, ids or tokens. The title is
 * taken out unless this answer may use it, and even then not from the start.
 */
export function plain(text: string, keepTitle = false): string {
  const trimmed = text.replace(TITLE_FIRST, "");
  let body = (trimmed === text ? text : trimmed.charAt(0).toUpperCase() + trimmed.slice(1))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(UUID, "")
    .replace(TOKEN, "")
    .replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, "")
    .replace(/[*_`#>~|{}[\]<]/g, "")
    .replace(TITLE_ANYWHERE, (title) => (keepTitle ? title : ""))
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  if (body.length > MAX_SPOKEN) {
    const cut = body.slice(0, MAX_SPOKEN);
    body = `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "")}.`;
  }
  return body;
}

export { OWNER_TITLE };
