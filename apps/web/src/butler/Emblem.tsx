import { useEffect, useRef, useState } from "react";
import art from "./assets/emblem.svg";
import seek from "./assets/seek.svg";
import { type LifeState, startLife } from "./life";
import { cn } from "../lib/utils";

/** The star. Still unless it is given a state; small ones never are. */
export function Emblem({ state, size, className }: { state?: LifeState; size?: number; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const part = (name: string) => root.current?.querySelector<HTMLElement>(`.butler-${name}`) ?? null;
    if (!state) return;
    return startLife({ glow: part("glow"), ember: part("ember"), seek: part("seek") }, state);
  }, [state]);
  return (
    <div ref={root} aria-hidden className={cn("butler-emblem", className)} style={size ? ({ "--emblem": `${size}px` } as React.CSSProperties) : undefined}>
      <div className="butler-glow" />
      <img className="butler-art" src={art} alt="" />
      {state === "thinking" && <img className="butler-seek" src={seek} alt="" />}
      <div className="butler-ember" />
    </div>
  );
}

/** Shown while Butler works on a reply: the arc runs until the first words, then one flare. */
export function WorkingEmblem({ waiting }: { waiting: boolean }) {
  const [shown, setShown] = useState(waiting);
  useEffect(() => {
    if (waiting) return setShown(true);
    const timer = setTimeout(() => setShown(false), 700);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (!shown) return null;
  return (
    <div className="flex justify-center overflow-hidden py-4">
      <Emblem state={waiting ? "thinking" : "arrived"} size={220} />
    </div>
  );
}
