/**
 * What a hands-free conversation remembers: its last turns and when it began. Held in memory
 * only, so it goes when the Durable Object does, and is never written down.
 */
export const CONVERSATION_MS = 10 * 60_000;
const MAX_TURNS = 6;
/** One owner, so a few is plenty. */
const MAX_KEPT = 4;

export interface Turn {
  question: string;
  answer: string;
}
export interface Conversation {
  startedAt: number;
  turns: readonly Turn[];
  add(turn: Turn): void;
}

export class Conversations {
  private readonly kept = new Map<string, { startedAt: number; turns: Turn[] }>();

  /** The conversation with this id, or null when it has run its ten minutes. */
  open(id: string, now = Date.now()): Conversation | null {
    let found = this.kept.get(id);
    if (!found) {
      found = { startedAt: now, turns: [] };
      this.kept.set(id, found);
      for (const old of [...this.kept.keys()].slice(0, -MAX_KEPT)) this.kept.delete(old);
    }
    if (Date.now() - found.startedAt >= CONVERSATION_MS) return null;
    const { startedAt, turns } = found;
    return {
      startedAt,
      turns,
      add(turn) {
        turns.push(turn);
        if (turns.length > MAX_TURNS) turns.shift();
      },
    };
  }
}
