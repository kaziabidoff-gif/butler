/** What goes around the star: the large panel on Today, and the strip on every other page. */
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import { cn } from "../../lib/utils";
import { StarPlace, useVoice, useTalkState } from "./Conversation";
import type { Phase, Timing } from "./talk";

const STATUS: Record<Phase, string> = {
  starting: "Waiting for the microphone",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Conversation over",
  error: "Something went wrong",
};
/** How long the strip keeps an answer, a goodbye or a problem on screen. */
const CAPTION_MS = 6000;
const GOODBYE_MS = 4000;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const measured = (t: Timing) =>
  `Voice began ${seconds(t.total)} after you stopped: pause ${seconds(t.pause)}, hearing ${seconds(t.transcribe)}, answer ${seconds(t.answer)}, voice ${seconds(t.voice)}`;

export function TodayConversation({ onType }: { onType: () => void }) {
  const { talk, start, end } = useVoice();
  const { phase, heard, answer, message, timing } = useTalkState(talk);
  const over = phase === "ended" || phase === "error";

  return (
    <div className="relative flex w-full flex-col items-center gap-3 px-7">
      <p role="status" className="butler-brass text-2xl font-medium">{STATUS[phase]}</p>
      <StarPlace place="large" />
      <div className="relative grid w-full max-w-md grid-cols-2 gap-3">
        {over ? (
          <>
            <Button variant="outline" className="h-12" onClick={end}>Close</Button>
            <Button className="h-12" onClick={start}>Start again</Button>
          </>
        ) : (
          <>
            <Button variant="outline" className={cn("h-12", phase !== "listening" && "col-span-2")} onClick={end}>End</Button>
            {phase === "listening" && <Button className="h-12" onClick={() => talk?.done()}>Done</Button>}
          </>
        )}
      </div>
      {phase === "speaking" && <p className="text-sm text-fg-muted">Tap the star to interrupt</p>}
      {phase === "error" && <p role="alert" className="text-lg leading-7 text-danger">{message}</p>}
      {phase === "ended" && <p className="text-lg leading-7">{message}</p>}
      {answer && (
        <>
          <p className={cn("max-w-md font-medium text-balance", answer.length > 90 ? "text-xl leading-7" : "text-2xl leading-8")}>{answer}</p>
          <p className="text-sm text-fg-muted">You asked: {heard}</p>
          {timing && <p className="text-xs text-fg-muted">{measured(timing)}</p>}
        </>
      )}
      <button type="button" onClick={onType} className="cursor-pointer rounded-full px-4 py-2 text-sm text-fg-muted underline underline-offset-4">
        Type instead
      </button>
    </div>
  );
}

/** A row of its own above the tab bar, so the star never covers a button, a field or the keyboard. */
export function ConversationDock() {
  const { talk, side, end } = useVoice();
  const { phase, answer, message } = useTalkState(talk);
  const over = phase === "ended" || phase === "error";
  const [faded, setFaded] = useState(false);

  useEffect(() => {
    setFaded(false);
    const timer = setTimeout(() => setFaded(true), CAPTION_MS);
    return () => clearTimeout(timer);
  }, [answer]);
  // A conversation that is over leaves this page once it has said why.
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(end, phase === "error" ? CAPTION_MS : GOODBYE_MS);
    return () => clearTimeout(timer);
  }, [over, phase, end]);

  return (
    <div className={cn("butler-dock flex h-[4.5rem] shrink-0 items-center gap-3 border-t border-border bg-bg px-3", side === "right" && "flex-row-reverse")}>
      <StarPlace place="dock" />
      {!over && <Button variant="outline" size="sm" onClick={end}>End</Button>}
      <div className={cn("min-w-0 flex-1", side === "right" ? "text-right" : "text-left")}>
        <p role="status" className="butler-brass text-sm font-medium">{STATUS[phase]}</p>
        {over ? (
          <p className="line-clamp-2 text-xs leading-4">{message}</p>
        ) : (
          answer && <p className={cn("line-clamp-2 text-xs leading-4 transition-opacity duration-700", faded && "opacity-0")}>{answer}</p>
        )}
      </div>
    </div>
  );
}
