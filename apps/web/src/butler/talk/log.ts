/**
 * What the microphone and the voice did in the last few turns, to see why one went deaf.
 * Names of steps and times only: no sound and no words. It stays on this device.
 */
export type Step = "turn" | "opened" | "first sound" | "speech ended" | "voice started" | "voice ended" | "reopened" | "voice timed out" | Trouble;
export type Trouble = "refused" | "audio not running" | "could not open" | "muted" | "no sound" | "ended";
export interface LogTurn {
  at: number;
  /** Each step with the milliseconds since the turn began. */
  events: [string, number][];
}

type Store = Pick<Storage, "getItem" | "setItem">;
const KEY = "butler.voice.log";
const TURNS = 5;

export function readVoiceLog(storage: Store): LogTurn[] {
  try {
    const found: unknown = JSON.parse(storage.getItem(KEY) ?? "[]");
    return Array.isArray(found) ? (found as LogTurn[]) : [];
  } catch {
    return [];
  }
}

export function createVoiceLog(storage: Store) {
  return (step: Step) => {
    const turns = readVoiceLog(storage);
    const now = Date.now();
    if (step === "turn" || !turns.length) turns.push({ at: now, events: [] });
    const turn = turns.at(-1)!;
    if (step !== "turn") turn.events.push([step, now - turn.at]);
    try {
      storage.setItem(KEY, JSON.stringify(turns.slice(-TURNS)));
    } catch {
      // A full or closed store must not stop the conversation.
    }
  };
}

/** Milliseconds from the start of a turn until real sound arrived: the time reopening took. */
export const readyAfter = (turn: LogTurn) => turn.events.find(([name]) => name === "first sound")?.[1] ?? null;
