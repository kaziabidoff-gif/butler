/** The conversation above the pages, and the star that is tapped during it. Nothing here restarts when the page changes. */
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { taskDataKeys } from "../../hooks/queries";
import { pulse } from "../pulse";
import { areaOf } from "../sky/signs";
import { FlatStar, useSky } from "../sky/Sky";
import { cn } from "../../lib/utils";
import { newTalk } from "./browser";
import { createSession, type Session } from "./session";
import type { Talk, TalkState } from "./talk";

interface Conversation {
  talk: Talk | null;
  start(): void;
  end(): void;
}

const Context = createContext<Conversation | null>(null);
export const useVoice = () => useContext(Context)!;

const IDLE: TalkState = { phase: "ended", heard: "", answer: "", message: "", timing: null, task: null };
const nothing = () => () => {};
export function useTalkState(talk: Talk | null): TalkState {
  return useSyncExternalStore(talk?.subscribe ?? nothing, talk?.state ?? (() => IDLE));
}

export function ConversationProvider({ children }: { children: (conversation: Conversation) => ReactNode }) {
  const [session] = useState<Session>(() => createSession(newTalk));
  const talk = useSyncExternalStore(session.subscribe, session.talk);
  const { phase, task } = useTalkState(talk);
  const { talking, star } = useSky();
  useEffect(() => talking(talk ? phase : null), [talk, phase]);
  // A reminder set by voice shows in the lists at once, and feeds the star.
  const queries = useQueryClient();
  useEffect(() => {
    if (!task) return;
    for (const queryKey of taskDataKeys) void queries.invalidateQueries({ queryKey });
    if (task.change === "removed") return;
    pulse("added");
    const area = areaOf(task.title);
    if (area) star?.sign(area);
  }, [task]);

  // Signing out, or closing the app, ends it. Hiding the app is handled by the conversation itself.
  useEffect(() => {
    window.addEventListener("pagehide", session.end);
    return () => {
      window.removeEventListener("pagehide", session.end);
      session.end();
    };
  }, [session]);

  const value: Conversation = { talk, start: session.start, end: session.end };
  return <Context.Provider value={value}>{children(value)}</Context.Provider>;
}

/** The star as a button, large on Today and small elsewhere. The living star sits behind it. */
export function Orb({ place }: { place: "large" | "corner" }) {
  const { talk, start } = useVoice();
  const { phase } = useTalkState(talk);
  const { star } = useSky();
  const over = phase === "ended" || phase === "error";

  return (
    <button
      type="button"
      data-star-seat
      data-phase={phase}
      data-place={place}
      className={cn("butler-orb", place === "large" ? "butler-seat" : "butler-corner")}
      aria-label={phase === "speaking" ? "Stop speaking and listen" : over ? "Start talking" : "Done speaking"}
      onPointerDown={() => pulse("press")}
      onClick={() => (over ? start() : talk?.tap())}
    >
      <FlatStar rank={3} mode={phase === "thinking" ? "thinking" : "still"} />
      {/* Rings tell the flat star's states apart; the living one does that itself. */}
      {!star && <span aria-hidden className="butler-state" />}
    </button>
  );
}
