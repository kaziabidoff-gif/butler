import { describe, expect, it } from "vitest";
import { createVoiceLog, readVoiceLog, readyAfter } from "../../src/butler/talk/log";

const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
};

describe("the voice log", () => {
  it("keeps the last five turns", () => {
    const storage = store();
    const log = createVoiceLog(storage);
    for (let i = 0; i < 7; i++) {
      log("turn");
      log("opened");
    }
    expect(readVoiceLog(storage)).toHaveLength(5);
  });

  it("reads as empty when what is kept is broken", () => {
    const storage = store();
    storage.setItem("butler.voice.log", "{");
    expect(readVoiceLog(storage)).toEqual([]);
  });

  it("says how long it took to hear, or nothing if it never did", () => {
    expect(readyAfter({ at: 0, events: [["opened", 90], ["first sound", 140]] })).toBe(140);
    expect(readyAfter({ at: 0, events: [["opened", 90], ["no sound", 2090]] })).toBeNull();
  });
});
