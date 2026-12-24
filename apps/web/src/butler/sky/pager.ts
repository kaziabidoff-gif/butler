/** The four tab pages slide on a spring and can be swiped; pages inside More rise up. */
import { type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { axisOf, dragged, isDeep, landing, mayStartSwipe, pageStyle, spring, TAB_PATHS, tabOf } from "./motion";
import { stillness, useSky } from "./Sky";

/** Things a sideways drag already means something to. */
const OWN_DRAG = "input, textarea, select, [contenteditable], pre, table, [role=tablist], [data-noswipe], dialog";

function mayDrag(from: Element, within: Element): boolean {
  if (from.closest(OWN_DRAG)) return false;
  if (window.getSelection()?.toString()) return false;
  for (let el: Element | null = from; el && el !== within; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}

export function usePager() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const sky = useSky();
  const api = useRef(sky);
  api.current = sky;
  const page = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLSpanElement>(null);
  const raf = useRef(0);
  const before = useRef(pathname);
  /** Set by a swipe, so the page that arrives starts where the finger left it. */
  const released = useRef<{ d: number; vel: number } | null>(null);
  const drag = useRef<{ x: number; y: number; on: boolean; id: number; pos: number; vel: number; t: number } | null>(null);
  const swipedAt = useRef(0);

  const tab = tabOf(pathname);
  const at = tab ?? (isDeep(pathname) ? 3 : 0);

  const draw = useCallback((d: number) => {
    const el = page.current;
    if (el) Object.assign(el.style, pageStyle(d));
    api.current.shift(d * 300);
  }, []);
  const lamp = (pos: number) => light.current?.style.setProperty("--at", String(pos));

  const slide = useCallback(
    (from: number, speed = 0) => {
      cancelAnimationFrame(raf.current);
      if (stillness()) return draw(0);
      let now = { pos: from, vel: speed };
      let last = performance.now();
      const frame = (time: number) => {
        now = spring(now, 0, (time - last) / 1000);
        last = time;
        draw(now.pos);
        if (now.pos || now.vel) raf.current = requestAnimationFrame(frame);
      };
      draw(from);
      raf.current = requestAnimationFrame(frame);
    },
    [draw],
  );

  useLayoutEffect(() => lamp(at), [at]);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = pathname;
    const swipe = released.current;
    released.current = null;
    const was = tabOf(from);
    const el = page.current;
    if (from === pathname || !el) return;
    if (tab !== null && tab === was) return;
    if (tab !== null && (swipe || was !== null)) {
      slide(swipe ? swipe.d : Math.sign(tab - was!), swipe?.vel);
      api.current.star?.cheer(0.45);
      return;
    }
    draw(0);
    if (stillness()) return;
    // A page inside More, or a tab coming back from one, rises into place.
    el.animate([{ opacity: 0, transform: "translateY(70px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 620, easing: "cubic-bezier(.16,1.1,.3,1)" });
    if (isDeep(pathname)) api.current.star?.cheer(0.5);
  }, [pathname, tab, slide, draw]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const release = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on || tab === null) return;
    swipedAt.current = performance.now();
    api.current.drag(null);
    const to = cancelled ? tab : landing(d.pos, d.vel);
    lamp(to);
    if (to === tab) return slide(tab - d.pos, -d.vel);
    released.current = { d: to - d.pos, vel: -d.vel };
    navigate(TAB_PATHS[to]!);
  };

  const handlers = {
    onPointerDown(e: PointerEvent) {
      drag.current = null;
      if (tab === null || !mayStartSwipe({ x: e.clientX, width: window.innerWidth, pointerType: e.pointerType })) return;
      if (!mayDrag(e.target as Element, e.currentTarget)) return;
      drag.current = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId, pos: tab, vel: 0, t: performance.now() };
    },
    onPointerMove(e: PointerEvent) {
      const d = drag.current;
      if (!d || tab === null || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      if (!d.on) {
        const axis = axisOf(dx, e.clientY - d.y);
        if (axis === "scroll") drag.current = null;
        if (axis !== "swipe") return;
        d.on = true;
        d.x = e.clientX;
        cancelAnimationFrame(raf.current);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const pos = dragged(tab, dx);
      const time = performance.now();
      d.vel = (pos - d.pos) / Math.max(0.008, (time - d.t) / 1000);
      d.pos = pos;
      d.t = time;
      if (stillness()) return;
      draw(tab - pos);
      lamp(pos);
      api.current.drag(pos);
    },
    onPointerUp: () => release(false),
    onPointerCancel: () => release(true),
    onClickCapture(e: { preventDefault(): void; stopPropagation(): void }) {
      if (performance.now() - swipedAt.current > 80) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  return { page, light, handlers, tab, at };
}
