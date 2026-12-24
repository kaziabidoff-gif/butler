/**
 * The conversation above the pages, and its one star. The star is a single element that is moved
 * between the places pages offer it (Today's large one, or the strip at the bottom) and glides
 * from where it was. Nothing here restarts when the page changes.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Emblem } from "../Emblem";
import { pulse } from "../pulse";
import { newTalk } from "./browser";
import { type Box, GLIDE_MS, glideFrom, readSide, saveSide, type Side, sideAt } from "./placement";
import { createSession, type Session } from "./session";
import type { Talk, TalkState } from "./talk";

export type Place = "large" | "dock";

interface Conversation {
  talk: Talk | null;
  side: Side;
  start(): void;
  end(): void;
  /** A page or the strip offers a place for the star, and takes it back. */
  offer(place: Place, el: HTMLElement): () => void;
}

const Context = createContext<Conversation | null>(null);
export const useVoice = () => useContext(Context)!;

const IDLE: TalkState = { phase: "ended", heard: "", answer: "", message: "", timing: null };
const nothing = () => () => {};
export function useTalkState(talk: Talk | null): TalkState {
  return useSyncExternalStore(talk?.subscribe ?? nothing, talk?.state ?? (() => IDLE));
}

/** Drags shorter than this are taps. */
const DRAG = 8;

export function ConversationProvider({ children }: { children: (conversation: Conversation) => ReactNode }) {
  const [session] = useState<Session>(() => createSession(newTalk));
  const talk = useSyncExternalStore(session.subscribe, session.talk);
  const [side, setSide] = useState<Side>(() => readSide(localStorage));
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "butler-star";
    return el;
  });
  const places = useRef<Partial<Record<Place, HTMLElement>>>({});
  /** Where the star was just before it was moved. */
  const was = useRef<Box | null>(null);
  const [moves, setMoves] = useState(0);
  const moved = useCallback(() => setMoves((n) => n + 1), []);

  const offer = useCallback(
    (place: Place, el: HTMLElement) => {
      places.current[place] = el;
      moved();
      return () => {
        // Measured now, while it is still on screen.
        if (el.contains(host)) was.current = host.getBoundingClientRect();
        if (places.current[place] === el) delete places.current[place];
        moved();
      };
    },
    [host, moved],
  );

  useLayoutEffect(() => {
    const place: Place = places.current.large ? "large" : "dock";
    const target = places.current[place];
    if (!talk || !target) {
      if (!talk) {
        host.remove();
        was.current = null;
      }
      return;
    }
    if (host.parentElement === target && !was.current) return;
    const from = was.current ?? (host.isConnected ? host.getBoundingClientRect() : null);
    was.current = null;
    if (host.parentElement !== target) target.appendChild(host);
    host.dataset.place = place;
    if (!from) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    host.animate(still ? [{ opacity: 0 }, { opacity: 1 }] : glideFrom(from, host.getBoundingClientRect()), { duration: GLIDE_MS, easing: "cubic-bezier(.3,0,.2,1)" });
  }, [talk, side, moves, host]);

  // Signing out, or closing the app, ends it. Hiding the app is handled by the conversation itself.
  useEffect(() => {
    window.addEventListener("pagehide", session.end);
    return () => {
      window.removeEventListener("pagehide", session.end);
      session.end();
    };
  }, [session]);

  const value: Conversation = {
    talk,
    side,
    offer,
    start: session.start,
    end: session.end,
  };
  const drop = (x: number) => {
    was.current = host.getBoundingClientRect();
    host.style.transform = "";
    const next = sideAt(x, window.innerWidth);
    saveSide(localStorage, next);
    setSide(next);
    moved();
  };

  return (
    <Context.Provider value={value}>
      {children(value)}
      {talk && createPortal(<Star talk={talk} onAgain={session.start} onDrop={drop} host={host} />, host)}
    </Context.Provider>
  );
}

/** Keeps room for the star and offers it that room. */
export function StarPlace({ place }: { place: Place }) {
  const { offer } = useVoice();
  const ref = useCallback((el: HTMLDivElement | null) => (el ? offer(place, el) : undefined), [offer, place]);
  return <div ref={ref} className="butler-star-place" data-place={place} />;
}

function Star({ talk, host, onAgain, onDrop }: { talk: Talk; host: HTMLElement; onAgain: () => void; onDrop: (x: number) => void }) {
  const { phase } = useTalkState(talk);
  const press = useRef<{ x: number; dragged: boolean } | null>(null);
  const dragged = useRef(false);
  const over = phase === "ended" || phase === "error";

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    pulse("press");
    dragged.current = false;
    if (host.dataset.place !== "dock") return;
    press.current = { x: event.clientX, dragged: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = press.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (!from.dragged && Math.abs(dx) < DRAG) return;
    from.dragged = true;
    host.style.transform = `translateX(${dx}px)`;
  };
  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    dragged.current = !!press.current?.dragged;
    press.current = null;
    if (dragged.current) onDrop(event.clientX);
  };

  return (
    <button
      type="button"
      data-phase={phase}
      className="butler-orb"
      aria-label={phase === "speaking" ? "Stop speaking and listen" : over ? "Start talking" : "Done speaking"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        press.current = null;
        host.style.transform = "";
      }}
      onClick={() => {
        if (dragged.current) return;
        if (over) onAgain();
        else talk.tap();
      }}
    >
      <Emblem rank={3} mode={phase === "thinking" ? "thinking" : "still"} />
      <span aria-hidden className="butler-state" />
    </button>
  );
}
