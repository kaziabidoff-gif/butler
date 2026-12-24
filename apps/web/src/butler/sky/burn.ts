/**
 * A finished task burns into sparks that feed the star. It is drawn on a copy of the row, so the
 * real list, its request and its Undo carry on untouched.
 */
import { useLayoutEffect, useRef } from "react";
import { areaOf } from "./signs";
import { stillness, useSky } from "./Sky";

const SPARKS = 16;

export function useBurn() {
  const sky = useSky();
  return (row: HTMLElement | null, title: string, project?: string) => {
    const area = areaOf(title, project);
    if (area) setTimeout(() => sky.star?.sign(area), stillness() ? 0 : 1150);
    if (!row || stillness()) return;

    const box = row.getBoundingClientRect();
    const copy = row.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-row");
    copy.classList.add("butler-burning");
    copy.setAttribute("aria-hidden", "true");
    Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    document.body.append(copy);
    row.style.visibility = "hidden";
    // Still there after the burn means the change did not happen.
    setTimeout(() => {
      row.style.visibility = "";
    }, 1200);
    copy.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(26px)" }], { duration: 420, delay: 400, fill: "forwards", easing: "ease-in" }).onfinish = () => copy.remove();

    const to = sky.centre();
    for (let i = 0; i < SPARKS; i++) {
      const spark = document.createElement("span");
      spark.className = "butler-spark";
      spark.setAttribute("aria-hidden", "true");
      document.body.append(spark);
      const x = box.left + 10 + Math.random() * Math.min(210, box.width);
      const y = box.top + box.height / 2 + Math.random() * 24 - 12;
      const bend = (Math.random() - 0.3) * 130;
      const move = (px: number, py: number, s: number) => `translate(${px}px,${py}px) scale(${s})`;
      spark.animate(
        [
          { opacity: 0, transform: move(x, y, 0.4) },
          { opacity: 1, transform: move(x + bend * 0.3, y - 24, 1.3), offset: 0.3 },
          { opacity: 1, transform: move((x + to.x) / 2 + bend, (y + to.y) / 2, 1), offset: 0.65 },
          { opacity: 0, transform: move(to.x, to.y, 0.3) },
        ],
        { duration: 820 + Math.random() * 380, delay: 300 + i * 16, easing: "cubic-bezier(.4,0,.5,1)", fill: "backwards" },
      ).onfinish = () => spark.remove();
    }
  };
}

/** Rows marked with `data-row` slide to their new places when one above them goes. */
export function useSlideUp<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const base = el.getBoundingClientRect().top;
    const next = new Map<string, number>();
    for (const row of el.querySelectorAll<HTMLElement>("[data-row]")) {
      const id = row.dataset.row!;
      const top = row.getBoundingClientRect().top - base;
      next.set(id, top);
      const was = tops.current.get(id);
      if (was === undefined || Math.abs(was - top) < 2 || stillness()) continue;
      const d = was - top;
      row.animate([{ transform: `translateY(${d}px)` }, { transform: `translateY(${-d * 0.06}px)`, offset: 0.7 }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.3,1)" });
    }
    tops.current = next;
  });
  return root;
}
