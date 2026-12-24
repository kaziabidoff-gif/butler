/** What goes around the star: the large panel on Today, and the caption on every other page. */
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import { cn } from "../../lib/utils";
import { Orb, useVoice, useTalkState } from "./Conversation";
import type { Phase, TaskChange, Timing } from "./talk";

const STATUS: Record<Phase, string> = {
  starting: "Waiting for the microphone",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Conversation over",
  error: "Something went wrong",
};
/** How long the caption keeps an answer, a goodbye or a problem on screen. */
const CAPTION_MS = 6000;
const GOODBYE_MS = 4000;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const measured = (t: Timing) =>
  `Voice began ${seconds(t.total)} after you stopped: pause ${seconds(t.pause)}, hearing ${seconds(t.transcribe)}, answer ${seconds(t.answer)}, voice ${seconds(t.voice)}`;

/** What was just saved by voice, with the way back. */
function Added({ task, onUndo }: { task: TaskChange; onUndo(): void }) {
  if (task.change === "removed") return <p className="text-sm text-fg-muted">Removed: {task.title}</p>;
  return (
    <div className="flex w-full max-w-md items-center justify-between gap-3 text-left">
      <p className="min-w-0 text-sm leading-5">
        <span className="block truncate font-medium">{task.title}</span>
        <span className="butler-brass">{task.when}</span>
      </p>
      <Button variant="outline" size="sm" onClick={onUndo}>Undo</Button>
    </div>
  );
}

export function TodayConversation({ onType }: { onType: () => void }) {
  const { talk, start, end } = useVoice();
  const { phase, heard, answer, message, timing, task } = useTalkState(talk);
  const over = phase === "ended" || phase === "error";

  return (
    <div className="relative flex w-full flex-col items-center gap-3 px-7">
      <p role="status" className="butler-brass text-2xl font-medium">{STATUS[phase]}</p>
      <Orb place="large" />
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
      {task && <Added task={task} onUndo={() => void talk?.undo()} />}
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

/** Away from Today: the small star at the top right, and what is being said above the tab bar. */
export function ConversationCaption() {
  const { talk, end } = useVoice();
  const { phase, answer, message, task } = useTalkState(talk);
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
    <>
      <Orb place="corner" />
      <div className="butler-caption">
        <div className="min-w-0 flex-1">
          <p role="status" className="butler-brass text-sm font-medium">{STATUS[phase]}</p>
          {over ? (
            <p className="line-clamp-3 text-base leading-6">{message}</p>
          ) : (
            answer && !faded && <p className="line-clamp-3 text-base leading-6">{answer}</p>
          )}
          {task && <Added task={task} onUndo={() => void talk?.undo()} />}
        </div>
        {!over && <Button variant="outline" size="sm" onClick={end}>End</Button>}
      </div>
    </>
  );
}
