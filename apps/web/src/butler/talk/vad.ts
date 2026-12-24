/**
 * Finds where the owner's speech starts and ends, from the sound level alone. It adapts to the
 * room: the noise floor is the quietest it has been lately. Time is counted in samples, so it
 * needs no clock and no browser.
 */
import { loudness, SAMPLE_RATE } from "./wav";

/** This much quiet after speaking ends the turn. */
export const SILENCE_MS = 900;
/** Less speech than this in a clip is a cough or a knock. */
export const MIN_SPEECH_MS = 250;
export const MAX_SECONDS = 30;

/** Nothing quieter than this is speech, however quiet the room. */
const MIN_LEVEL = 0.012;
/** And the bar never rises above this, so a loud room cannot hide a voice. */
const MAX_THRESHOLD = 0.08;
/** How far above the room speech has to be. */
const RATIO = 2.8;
/** Speech is let fall this far below the bar before it counts as quiet. */
const HOLD = 0.7;
const NOISE_WINDOW_MS = 2500;
/** Kept from before the first sound and after the last, so no word is clipped. */
const PREROLL_MS = 300;
const TAIL_MS = 200;

export type Heard = { type: "start" } | { type: "ignored" } | { type: "utterance"; samples: Float32Array; quietMs: number };

const ms = (block: Float32Array) => (block.length / SAMPLE_RATE) * 1000;

export function createEar() {
  const levels: { level: number; ms: number }[] = [];
  let blocks: Float32Array[] = [];
  let kept = 0;
  let peak = 0;
  /** Index of the first block of the speech now being heard, or -1. */
  let start = -1;
  let lastVoiced = -1;
  let voiced = 0;
  let quiet = 0;
  let run = 0;

  const reset = () => {
    blocks = [];
    kept = 0;
    peak = 0;
    start = -1;
    lastVoiced = -1;
    voiced = 0;
    quiet = 0;
    run = 0;
  };

  const threshold = (level: number, duration: number) => {
    levels.push({ level, ms: duration });
    let span = levels.reduce((sum, l) => sum + l.ms, 0);
    while (span > NOISE_WINDOW_MS) span -= levels.shift()!.ms;
    const floor = Math.min(...levels.map((l) => l.level));
    return Math.min(MAX_THRESHOLD, Math.max(MIN_LEVEL, floor * RATIO));
  };

  const join = (from: number, to: number) => {
    const parts = blocks.slice(Math.max(0, from), to);
    const out = new Float32Array(Math.min(MAX_SECONDS * SAMPLE_RATE, parts.reduce((n, b) => n + b.length, 0)));
    let at = 0;
    for (const part of parts) {
      out.set(part.subarray(0, out.length - at), at);
      at += Math.min(part.length, out.length - at);
    }
    return out;
  };

  /** The speech heard, with a little either side. */
  const clip = () => {
    const size = ms(blocks[0]!);
    return join(start - Math.ceil(PREROLL_MS / size), lastVoiced + 1 + Math.ceil(TAIL_MS / size));
  };

  const finish = (): Heard => {
    const result: Heard = voiced >= MIN_SPEECH_MS ? { type: "utterance", samples: clip(), quietMs: quiet } : { type: "ignored" };
    reset();
    return result;
  };

  return {
    reset,
    /** True while the owner seems to be speaking. */
    hearing: () => start >= 0,
    feed(block: Float32Array): Heard | null {
      const duration = ms(block);
      const level = loudness(block);
      const bar = threshold(level, duration);
      blocks.push(block.slice());
      kept += duration;
      peak = Math.max(peak, level);
      while (kept > MAX_SECONDS * 1000) {
        kept -= ms(blocks.shift()!);
        start = Math.max(-1, start - 1);
        lastVoiced--;
      }

      const loud = level > (start >= 0 ? bar * HOLD : bar);
      if (start < 0) {
        run = loud ? run + 1 : 0;
        // Two blocks in a row, so a single tap on the phone starts nothing.
        if (run < 2) return null;
        start = blocks.length - 2;
        lastVoiced = blocks.length - 1;
        voiced = duration * 2;
        return { type: "start" };
      }
      if (loud) {
        voiced += duration;
        lastVoiced = blocks.length - 1;
        quiet = 0;
      } else quiet += duration;
      const full = (blocks.length - start) * duration >= MAX_SECONDS * 1000 - PREROLL_MS;
      return quiet >= SILENCE_MS || full ? finish() : null;
    },
    /** For the Done button: what has been said, without waiting for quiet. Null if only silence. */
    take(): Float32Array | null {
      const samples = start >= 0 ? clip() : peak >= MIN_LEVEL ? join(0, blocks.length) : null;
      reset();
      return samples;
    },
  };
}
