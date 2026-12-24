/**
 * What a hands-free conversation remembers: its last turns and when it began. Held in memory
 * only, so it goes when the Durable Object does, and is never written down.
 */
import type { Topic } from "../ask/general";
import type { Kind, When } from "./command";

export const CONVERSATION_MS = 10 * 60_000;
const MAX_TURNS = 6;
/** One owner, so a few is plenty. */
const MAX_KEPT = 4;

export interface Turn {
  question: string;
  answer: string;
  /** Task answers are never sent along with a general question. */
  about?: Topic;
}
/** The reminder being made by voice. Like the turns, it is only held in memory. */
export interface VoiceTasks {
  /** New tasks added in this conversation. */
  made: number;
  /** The one that can still be undone or changed. */
  last: { id: string; title: string; due: string; remind: string | null; as: Kind } | null;
  /** What "Want the rest?" was offering. */
  rest?: string[];
  /** What the one short question was about. */
  pending: ({ title: string; taskId: string | null; as: Kind; dueAt: string | null } & When) | null;
}
export interface Conversation {
  voice: VoiceTasks;
  startedAt: number;
  turns: readonly Turn[];
  add(turn: Turn): void;
}

export class Conversations {
  private readonly kept = new Map<string, { startedAt: number; turns: Turn[]; voice: VoiceTasks }>();

  /** What this conversation added, even once its ten minutes are over, so Undo still works. */
  added(id: string): VoiceTasks | null {
    return this.kept.get(id)?.voice ?? null;
  }

  /** The conversation with this id, or null when it has run its ten minutes. */
  open(id: string, now = Date.now()): Conversation | null {
    let found = this.kept.get(id);
    if (!found) {
      found = { startedAt: now, turns: [], voice: { made: 0, last: null, pending: null } };
      this.kept.set(id, found);
      for (const old of [...this.kept.keys()].slice(0, -MAX_KEPT)) this.kept.delete(old);
    }
    if (Date.now() - found.startedAt >= CONVERSATION_MS) return null;
    const { startedAt, turns, voice } = found;
    return {
      voice,
      startedAt,
      turns,
      add(turn) {
        turns.push(turn);
        if (turns.length > MAX_TURNS) turns.shift();
      },
    };
  }
}
