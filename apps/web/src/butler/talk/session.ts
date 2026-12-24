/** The one conversation, held above the pages so that changing page does not touch it. */
import type { Talk } from "./talk";

export function createSession(newTalk: () => Talk) {
  let talk: Talk | null = null;
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const live = () => !!talk && talk.state().phase !== "ended" && talk.state().phase !== "error";

  return {
    talk: () => talk,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Must be called straight from a tap. Does nothing while a conversation is running. */
    start() {
      if (live()) return;
      talk?.cancel();
      talk = newTalk();
      talk.start();
      changed();
    },
    /** End, Close, sign-out: the microphone is closed and nothing of it stays. */
    end() {
      if (!talk) return;
      talk.cancel();
      talk = null;
      changed();
    },
  };
}
export type Session = ReturnType<typeof createSession>;
