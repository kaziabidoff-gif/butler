import { describe, expect, it } from "vitest";
import { createEar, MIN_SPEECH_MS, SILENCE_MS } from "../../src/butler/talk/vad";

const RATE = 16_000;
/** One microphone block of about 43 ms at the given loudness. */
const block = (level: number) => new Float32Array(683).fill(level);
const blocks = (ms: number) => Math.round(ms / (683 / 16));

function listen() {
  const ear = createEar();
  const events: { type: string; at: number; samples?: Float32Array; quietMs?: number }[] = [];
  let at = 0;
  const play = (ms: number, level: number | ((i: number) => number)) => {
    for (let i = 0; i < blocks(ms); i++) {
      const event = ear.feed(block(typeof level === "number" ? level : level(i)));
      at += 683 / 16;
      if (event) events.push({ ...event, at });
    }
  };
  /** Speech rises and falls: every fifth block dips close to the room's noise. */
  const speak = (ms: number, loud = 0.2, room = 0.002) => play(ms, (i) => (i % 5 === 4 ? room : loud));
  const types = () => events.map((e) => e.type);
  return { ear, events, play, speak, types };
}

describe("finding the end of speech", () => {
  it("ends about 0.9 s after the owner stops", () => {
    const l = listen();
    l.play(500, 0.002);
    l.speak(1500);
    const stopped = l.events[0]!.at + 1500;
    l.play(2000, 0.002);
    expect(SILENCE_MS).toBe(900);
    expect(l.types()).toEqual(["start", "utterance"]);
    expect(l.events[1]!.at - stopped).toBeGreaterThan(700);
    expect(l.events[1]!.at - stopped).toBeLessThan(1100);
    expect(l.events[1]!.quietMs).toBeGreaterThanOrEqual(900);
  });

  it("does not cut off at a short pause", () => {
    const l = listen();
    l.speak(800);
    l.play(600, 0.002);
    l.speak(800);
    l.play(1500, 0.002);
    expect(l.types()).toEqual(["start", "utterance"]);
  });

  it("keeps only the speech and a little around it", () => {
    const l = listen();
    l.play(5000, 0.002);
    l.speak(1000);
    l.play(3000, 0.002);
    const seconds = l.events.at(-1)!.samples!.length / RATE;
    expect(seconds).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(1.7);
  });

  it("drops a click or a cough too short to be words", () => {
    const l = listen();
    l.play(500, 0.002);
    l.play(120, 0.3);
    l.play(1500, 0.002);
    expect(MIN_SPEECH_MS).toBe(250);
    expect(l.types()).toEqual(["start", "ignored"]);
  });

  it("does not hear a single loud block at all", () => {
    const l = listen();
    l.play(500, 0.002);
    l.play(43, 0.5);
    l.play(1500, 0.002);
    expect(l.types()).toEqual([]);
  });
});

describe("noise", () => {
  it("ignores a steady hum", () => {
    const l = listen();
    l.play(10_000, 0.02);
    expect(l.types()).toEqual([]);
  });

  it("still finds the end of speech over that hum", () => {
    const l = listen();
    l.play(2000, 0.02);
    l.speak(1500, 0.2, 0.02);
    l.play(1500, 0.02);
    expect(l.types()).toEqual(["start", "utterance"]);
  });

  it("gets used to a fan that switches on", () => {
    const l = listen();
    l.play(1000, 0.002);
    l.play(8000, 0.025);
    // At most one false start, which closes once the new level is the room.
    expect(l.types().filter((t) => t === "utterance").length).toBeLessThanOrEqual(1);
    const before = l.events.length;
    l.play(5000, 0.025);
    expect(l.events.length).toBe(before);
  });

  it("gives up waiting after thirty seconds of unbroken sound", () => {
    const l = listen();
    l.play(1000, 0.002);
    l.speak(31_000);
    expect(l.types()).toContain("utterance");
    expect(l.events.find((e) => e.type === "utterance")!.samples!.length).toBeLessThanOrEqual(30 * RATE);
  });
});

describe("the Done button", () => {
  it("takes what has been said without waiting for silence", () => {
    const l = listen();
    l.speak(1000);
    expect(l.ear.take()!.length).toBeGreaterThan(RATE * 0.8);
  });

  it("takes quiet speech the ear did not catch in a loud room", () => {
    const l = listen();
    l.play(3000, 0.07);
    expect(l.types()).toEqual([]);
    expect(l.ear.take()!.length).toBeGreaterThan(RATE);
  });

  it("has nothing to take from a silent room", () => {
    const l = listen();
    l.play(2000, 0.002);
    expect(l.ear.take()).toBeNull();
  });
});
