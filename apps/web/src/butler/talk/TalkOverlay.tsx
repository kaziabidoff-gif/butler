import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../components/ui";
import { cn } from "../../lib/utils";
import fog from "../assets/fog.webp";
import { Emblem } from "../Emblem";
import { WORDS } from "../words";
import type { Phase, Talk } from "./talk";

const STATUS: Record<Phase, string> = {
  starting: "Waiting for the microphone",
  listening: "Listening",
  thinking: WORDS.finding,
  speaking: "Speaking",
  answered: "Answer",
  error: "Something went wrong",
};

/** The full screen for one question. Every state says its name and offers Cancel, Stop or Close. */
export function TalkOverlay({ talk, onClose, onAgain, onType }: { talk: Talk; onClose: () => void; onAgain: () => void; onType: () => void }) {
  const { phase, heard, answer, error } = useSyncExternalStore(talk.subscribe, talk.state);
  const replying = phase === "speaking" || phase === "answered";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={STATUS[phase]} className="butler-talk fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-bg px-7 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2rem)] text-center">
      <img className="butler-fog" src={fog} alt="" />
      {(phase === "listening" || phase === "thinking" || phase === "starting") && (
        <h1 className="butler-line relative">{phase === "thinking" ? WORDS.fog : WORDS.speak}</h1>
      )}
      <button
        type="button"
        onClick={() => talk.done()}
        disabled={phase !== "listening"}
        aria-label="Done speaking"
        className={cn("relative shrink-0 rounded-full enabled:cursor-pointer", replying ? "mt-2" : "my-auto")}
      >
        <Emblem rank={3} mode={phase === "thinking" ? "thinking" : "still"} size={replying ? 190 : 280} />
      </button>

      <div className={cn("relative flex w-full max-w-md flex-col gap-3", replying && "min-h-0 flex-1 overflow-y-auto pt-4")}>
        <p role="status" className="butler-brass text-base font-medium">{STATUS[phase]}</p>
        {replying && (
          <>
            <p className={cn("font-medium text-balance", answer.length > 90 ? "text-xl leading-7" : "text-3xl leading-9")}>{answer}</p>
            <p className="text-sm text-fg-muted">You asked: {heard}</p>
          </>
        )}
        {phase === "error" && <p role="alert" className="text-lg leading-7 text-danger">{error}</p>}
      </div>

      <div className="relative mt-4 grid w-full max-w-md grid-cols-2 gap-3">
        {phase === "listening" || phase === "thinking" || phase === "starting" ? (
          <>
            <Button variant="outline" className={cn("h-14", phase !== "listening" && "col-span-2")} onClick={onClose} autoFocus>Cancel</Button>
            {phase === "listening" && <Button className="h-14" onClick={() => talk.done()}>Done</Button>}
          </>
        ) : (
          <>
            <Button variant="outline" className="h-14" onClick={onClose}>{phase === "speaking" ? "Stop" : "Close"}</Button>
            <Button className="h-14" onClick={onAgain}>Ask again</Button>
          </>
        )}
      </div>
      <button type="button" onClick={onType} className="relative mt-3 cursor-pointer rounded-full px-4 py-2 text-sm text-fg-muted underline underline-offset-4">
        Type instead
      </button>
    </div>,
    document.body,
  );
}
