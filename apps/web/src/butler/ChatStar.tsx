import { useEffect } from "react";
import { FlatStar, useSky } from "./sky/Sky";
import { WORDS } from "./words";

/** The star beside the message box, in its own row so it never covers anything. */
export function ChatStar({ waiting, answering }: { waiting: boolean; answering: boolean }) {
  const sky = useSky();
  const { chatting } = sky;
  const mode = waiting ? "waiting" : answering ? "answering" : null;
  useEffect(() => chatting(mode), [mode]);
  useEffect(() => () => chatting(null), []);
  if (sky.star) {
    return (
      <>
        {/* Where the small star rests on this page, under its header. */}
        <div data-star-seat aria-hidden className="butler-chat-seat" />
        <p role="status" className="butler-brass shrink-0 text-center text-sm">
          {waiting ? WORDS.finding : answering ? WORDS.answering : ""}
        </p>
      </>
    );
  }
  return (
    <div className="relative flex h-14 shrink-0 items-center justify-center overflow-hidden">
      <FlatStar rank={2} mode={waiting ? "thinking" : answering ? "still" : "rest"} size={40} />
      <p role="status" className="butler-brass absolute left-[calc(50%+2.25rem)] text-sm">
        {waiting ? WORDS.finding : answering ? WORDS.answering : ""}
      </p>
    </div>
  );
}
