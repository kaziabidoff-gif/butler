/** How every spoken reply addresses the owner. */
export const OWNER_TITLE = "Mr. Fool";

const MAX_SPOKEN = 400;
const TITLE_ANYWHERE = /\bmr\.?\s*fool(?:['’]s)?[,.!]?/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const TOKEN = /\b(?:tev|tal)_[\w-]+/g;

/** Plain, short text that Siri can read: no Markdown, links, ids or tokens, and the title once. */
export function speakable(text: string): string {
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
  return `${OWNER_TITLE}. ${body}`;
}
