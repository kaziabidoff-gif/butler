/**
 * The one star, behind every page. It draws on a single canvas and goes to whatever the page
 * marks with `data-star-seat`, or to a small place at the top right. Without WebGL2, or in the
 * light theme, there is no canvas and pages show the flat star as before.
 */
import { type ComponentProps, createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Emblem, Fog } from "../Emblem";
import { stage } from "../pulse";
import type { Phase } from "../talk/talk";
import { type LivingStar, livingStar } from "./livingStar.js";
import { type ChatMode, modeFor, react, SECRET } from "./mode";
import { spring } from "./motion";
import { type Box, cornerSeat, dragPlace, type Place, placeOf } from "./places";

export interface Sky {
  /** Null when there is no living star. */
  star: LivingStar | null;
  talking(phase: Phase | null): void;
  chatting(mode: ChatMode): void;
  /** A finger is between two pages: the position in pages, or null once it lets go. */
  drag(pos: number | null): void;
  /** How far sideways the page is drawn from where it will rest. */
  shift(px: number): void;
  /** The star's middle on the screen, for sparks to fly to. */
  centre(): { x: number; y: number };
}

const none: Sky = { star: null, talking: () => {}, chatting: () => {}, drag: () => {}, shift: () => {}, centre: () => ({ x: 0, y: 0 }) };
const Context = createContext<Sky>(none);
export const useSky = () => useContext(Context);

export const stillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The flat star, drawn only when there is no living one. */
export function FlatStar(props: ComponentProps<typeof Emblem>) {
  return useSky().star ? null : <Emblem {...props} />;
}

/** The flat fog, likewise: the living star has its own. */
export function FlatFog() {
  return useSky().star ? null : <Fog />;
}

/** How long after a change the page may still be moving under the star's seat. */
const FOLLOW_MS = 900;
/** Above every flat star, so that events reach the living one. */
const RANK = 9;

export function SkyProvider({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [star, setStar] = useState<LivingStar | null>(null);
  const [sky] = useState(() => createController());

  useEffect(() => {
    const root = document.documentElement;
    let made: { star: LivingStar; end(): void } | null = null;
    const end = () => {
      made?.end();
      made = null;
      setStar(null);
    };
    // Its night sky is opaque, so it belongs to the dark theme only.
    const match = () => {
      const dark = root.classList.contains("dark");
      if (!dark) end();
      else if (!made && host.current) {
        made = create(host.current, end);
        if (made) {
          sky.use(made.star, host.current);
          setStar(made.star);
        }
      }
    };
    match();
    const watch = new MutationObserver(match);
    watch.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => {
      watch.disconnect();
      end();
    };
  }, [sky]);

  useEffect(() => {
    if (!star) return;
    document.documentElement.setAttribute("data-sky", "");
    const leave = stage.join({ rank: RANK, setActive: () => {}, react: (beat, power) => react(star, beat, power) });
    const moved = () => sky.kick();
    const scrolled = () => sky.kick(true);
    const clicked = (e: Event) => {
      if ((e.target as Element).closest?.('[role="switch"]')) star.level(0.7);
    };
    const changes = new MutationObserver(moved);
    changes.observe(document.body, { childList: true, subtree: true });
    addEventListener("resize", moved);
    document.addEventListener("scroll", scrolled, { capture: true, passive: true });
    document.addEventListener("click", clicked, true);
    sky.kick(true);
    return () => {
      leave();
      changes.disconnect();
      removeEventListener("resize", moved);
      document.removeEventListener("scroll", scrolled, { capture: true });
      document.removeEventListener("click", clicked, true);
      sky.stop();
      document.documentElement.removeAttribute("data-sky");
    };
  }, [star, sky]);

  return (
    <Context.Provider value={{ ...sky.api, star }}>
      <div ref={host} aria-hidden className="butler-sky" />
      {children}
    </Context.Provider>
  );
}

/** A fresh canvas each time: one that has been destroyed cannot be drawn on again. */
function create(host: HTMLElement, lost: () => void) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  let star: LivingStar | null = null;
  try {
    star = livingStar(canvas, { app: true, fog: true, secret: SECRET });
  } catch {
    star = null;
  }
  if (!star) {
    canvas.remove();
    return null;
  }
  const made = star;
  canvas.addEventListener("webglcontextlost", lost);
  return {
    star: made,
    end() {
      canvas.removeEventListener("webglcontextlost", lost);
      made.destroy();
      canvas.remove();
    },
  };
}

/** Moves the star toward its seat. It runs only while something is changing. */
function createController() {
  let star: LivingStar | null = null;
  let host: HTMLElement | null = null;
  let raf = 0;
  let last = 0;
  let until = 0;
  let dragging: number | null = null;
  let shifted = 0;
  let talk: Phase | null = null;
  let chat: ChatMode = null;
  let at = [0, -0.091, 1].map((pos) => ({ pos, vel: 0 }));

  const canvasBox = (): Box => host!.getBoundingClientRect();
  const target = (): Place => {
    if (dragging !== null) return dragPlace(dragging);
    const canvas = canvasBox();
    const seats = document.querySelectorAll("[data-star-seat]");
    const seat = seats[seats.length - 1]?.getBoundingClientRect();
    if (seat?.width) return placeOf({ left: seat.left - shifted, top: seat.top, width: seat.width, height: seat.height }, canvas);
    const top = document.querySelector("main")?.getBoundingClientRect().top ?? 56;
    return placeOf(cornerSeat(canvas, top + 4), canvas);
  };
  const put = () => star?.place(at[0]!.pos, at[1]!.pos, at[2]!.pos);
  const frame = (now: number) => {
    const goal = target();
    const dt = (now - last) / 1000;
    last = now;
    at = at.map((from, i) => spring(from, goal[i]!, dt));
    put();
    const settled = at.every((a, i) => a.pos === goal[i]);
    raf = settled && now > until && dragging === null ? 0 : requestAnimationFrame(frame);
  };
  const jump = () => {
    at = target().map((pos) => ({ pos, vel: 0 }));
    put();
  };
  const kick = (now = false) => {
    if (!star) return;
    until = performance.now() + FOLLOW_MS;
    if (now || stillness()) jump();
    else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const show = () => star?.set(modeFor(talk, chat));

  return {
    use(next: LivingStar, element: HTMLElement) {
      star = next;
      host = element;
      show();
    },
    kick,
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      star = null;
    },
    api: {
      talking(phase: Phase | null) {
        talk = phase;
        show();
      },
      chatting(mode: ChatMode) {
        chat = mode;
        show();
      },
      drag(pos: number | null) {
        dragging = pos;
        kick(pos !== null);
      },
      shift(px: number) {
        shifted = px;
        kick();
      },
      centre() {
        if (!host) return { x: 0, y: 0 };
        const canvas = canvasBox();
        return { x: canvas.left + (at[0]!.pos + 0.5) * canvas.width, y: canvas.top + (at[1]!.pos + 0.5) * canvas.height };
      },
    },
  };
}
