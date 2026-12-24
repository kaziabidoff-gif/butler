import { type CSSProperties, useEffect, useRef } from "react";
import art from "./assets/emblem.svg";
import seek from "./assets/seek.svg";
import { createLife, drift, type Mode } from "./life";
import { stage } from "./pulse";
import fog from "./assets/fog.webp";
import { cn } from "../lib/utils";

/**
 * The star. With no rank it is a still picture. With one, it may move, but only while it is
 * on screen and no higher-ranked star is.
 */
export function Emblem({ rank, mode = "still", size, src = art, className }: { rank?: number; mode?: Mode; size?: number; src?: string; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const wanted = useRef(mode);
  const apply = useRef(() => {});
  wanted.current = mode;

  useEffect(() => {
    const el = root.current;
    if (!el || !rank) return;
    const part = (name: string) => el.querySelector<HTMLElement>(`.butler-${name}`);
    const life = createLife({ root: el, glow: part("glow"), ember: part("ember"), seek: part("seek"), rings: [...el.querySelectorAll<HTMLElement>(".butler-ring")] });
    let active = false;
    apply.current = () => life.setMode(active ? wanted.current : "still");
    const member = {
      rank,
      setActive: (next: boolean) => {
        active = next;
        apply.current();
      },
      react: life.react,
    };
    let leave: (() => void) | undefined;
    const watch = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) leave ??= stage.join(member);
      else {
        leave?.();
        leave = undefined;
      }
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      leave?.();
      life.stop();
    };
  }, [rank]);

  useEffect(() => apply.current(), [mode]);

  return (
    <div ref={root} aria-hidden className={cn("butler-emblem", className)} style={size ? ({ "--emblem": `${size}px` } as CSSProperties) : undefined}>
      <div className="butler-glow" />
      <img className="butler-art" src={src} alt="" />
      {rank && rank > 1 ? <img className="butler-seek" src={seek} alt="" style={{ visibility: mode === "thinking" ? undefined : "hidden" }} /> : null}
      <div className="butler-ember" />
      {rank ? [0, 1, 2].map((n) => <div key={n} className="butler-ring" />) : null}
    </div>
  );
}

/** The small star in the top bar: it answers events on screens with no larger star. */
export function HeaderStar({ className }: { className?: string }) {
  return <Emblem rank={1} src="/favicon.svg" className={cn("butler-small", className)} />;
}

/** The fog behind Today, drifting very slowly. */
export function Fog() {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => (ref.current ? drift(ref.current) : undefined), []);
  return <img ref={ref} className="butler-fog" src={fog} alt="" />;
}
