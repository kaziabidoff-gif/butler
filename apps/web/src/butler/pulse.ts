/** Carries real events to the one emblem that is allowed to move. */
import type { ChatStreamEvent } from "@talorys/shared";
import type { Beat } from "./life";

export interface Member {
  /** 1 the small star in the top bar, 2 the page's own star, 3 the voice screen. */
  rank: number;
  setActive(active: boolean): void;
  react(beat: Beat, power?: number): void;
}

/** How long to wait for a page's star before lighting the small one instead. */
const OPEN_WAIT = 1200;

export function createStage() {
  const members: Member[] = [];
  let opening = false;
  let waited = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const top = () => members.reduce<Member | undefined>((best, m) => (!best || m.rank >= best.rank ? m : best), undefined);
  const settle = () => {
    const leader = top();
    for (const m of members) m.setActive(m === leader);
    if (opening && leader && (leader.rank > 1 || waited)) {
      opening = false;
      clearTimeout(timer);
      leader.react("open", undefined);
    }
  };

  return {
    join(member: Member): () => void {
      members.push(member);
      settle();
      return () => {
        const at = members.indexOf(member);
        if (at < 0) return;
        members.splice(at, 1);
        member.setActive(false);
        settle();
      };
    },
    emit(beat: Beat, power?: number): void {
      top()?.react(beat, power);
    },
    /** The app has just opened. */
    open(): void {
      opening = true;
      timer = setTimeout(() => {
        waited = true;
        settle();
      }, OPEN_WAIT);
      settle();
    },
  };
}

export const stage = createStage();
export const pulse = (beat: Beat, power?: number) => stage.emit(beat, power);

export function beatForRequest(method: string, path: string, body: unknown, ok: boolean): Beat | null {
  if (method === "GET") return null;
  if (!ok) return "failed";
  if (method === "POST" && (path === "/tasks" || path === "/butler/typed")) return "added";
  const done = (body as { status?: unknown } | undefined)?.status === "done";
  return method === "PATCH" && /^\/tasks\/[^/]+$/.test(path) && done ? "completed" : null;
}

export function beatForChatEvent(event: ChatStreamEvent): Beat | null {
  if (event.type === "text") return "text";
  if (event.type === "error") return "failed";
  if (event.type !== "tool") return null;
  if (event.tool.status === "error") return "failed";
  if (event.tool.status !== "success") return null;
  if (event.tool.name === "create_task") return "added";
  return event.tool.name === "complete_task" ? "completed" : null;
}
