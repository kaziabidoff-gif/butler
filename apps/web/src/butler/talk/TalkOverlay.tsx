import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../components/ui";
import { cn } from "../../lib/utils";
import fog from "../assets/fog.webp";
import { Emblem } from "../Emblem";
import type { Phase, Talk, Timing } from "./talk";

const STATUS: Record<Phase, string> = {
  starting: "Waiting for the microphone",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Conversation over",
  error: "Something went wrong",
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const measured = (t: Timing) =>
  `Voice began ${seconds(t.total)} after you stopped: pause ${seconds(t.pause)}, hearing ${seconds(t.transcribe)}, answer ${seconds(t.answer)}, voice ${seconds(t.voice)}`;

/** The full screen for a conversation. Every state says its name and offers End or Close. */
export function TalkOverlay({ talk, onClose, onAgain, onType }: { talk: Talk; onClose: () => void; onAgain: () => void; onType: () => void }) {
  const { phase, heard, answer, message, timing } = useSyncExternalStore(talk.subscribe, talk.state);
  const over = phase === "ended" || phase === "error";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={STATUS[phase]} data-phase={phase} className="butler-talk fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-bg px-7 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2rem)] text-center">
      <img className="butler-fog" src={fog} alt="" />
      <p role="status" className="butler-brass relative text-2xl font-medium">{STATUS[phase]}</p>
      <button
        type="button"
        onClick={() => talk.tap()}
        disabled={phase !== "listening" && phase !== "speaking"}
        aria-label={phase === "speaking" ? "Stop speaking and listen" : "Done speaking"}
        className={cn("butler-orb relative shrink-0 rounded-full enabled:cursor-pointer", answer ? "mt-4" : "my-auto")}
      >
        <Emblem rank={3} mode={phase === "thinking" ? "thinking" : "still"} size={answer ? 190 : 280} />
        <span aria-hidden className="butler-state" />
      </button>

      <div className={cn("relative flex w-full max-w-md flex-col gap-3", (answer || over) && "min-h-0 flex-1 overflow-y-auto pt-4")}>
        {phase === "speaking" && <p className="text-sm text-fg-muted">Tap the star to interrupt</p>}
        {phase === "error" && <p role="alert" className="text-lg leading-7 text-danger">{message}</p>}
        {phase === "ended" && <p className="text-lg leading-7">{message}</p>}
        {answer && (
          <>
            <p className={cn("font-medium text-balance", answer.length > 90 ? "text-xl leading-7" : "text-3xl leading-9")}>{answer}</p>
            <p className="text-sm text-fg-muted">You asked: {heard}</p>
            {timing && <p className="text-xs text-fg-muted">{measured(timing)}</p>}
          </>
        )}
      </div>

      <div className="relative mt-4 grid w-full max-w-md grid-cols-2 gap-3">
        {over ? (
          <>
            <Button variant="outline" className="h-14" onClick={onClose}>Close</Button>
            <Button className="h-14" onClick={onAgain}>Start again</Button>
          </>
        ) : (
          <>
            <Button variant="outline" className={cn("h-14", phase !== "listening" && "col-span-2")} onClick={onClose} autoFocus>End</Button>
            {phase === "listening" && <Button className="h-14" onClick={() => talk.done()}>Done</Button>}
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
