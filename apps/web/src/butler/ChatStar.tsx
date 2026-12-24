import { Emblem } from "./Emblem";
import { WORDS } from "./words";

/** The star beside the message box, in its own row so it never covers anything. */
export function ChatStar({ waiting, answering }: { waiting: boolean; answering: boolean }) {
  return (
    <div className="relative flex h-14 shrink-0 items-center justify-center overflow-hidden">
      <Emblem rank={2} mode={waiting ? "thinking" : answering ? "still" : "rest"} size={40} />
      <p role="status" className="butler-brass absolute left-[calc(50%+2.25rem)] text-sm">
        {waiting ? WORDS.finding : answering ? WORDS.answering : ""}
      </p>
    </div>
  );
}
