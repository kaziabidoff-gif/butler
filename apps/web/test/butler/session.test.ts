import { describe, expect, it, vi } from "vitest";
import { createSession } from "../../src/butler/talk/session";
import { createTalk, type TalkDeps } from "../../src/butler/talk/talk";

function setup() {
  const opened: { stop: ReturnType<typeof vi.fn>; mute: ReturnType<typeof vi.fn> }[] = [];
  const spoken: string[] = [];
  const newTalk = vi.fn(() =>
    createTalk({
      openMic: async () => {
        const mic = { stop: vi.fn(), mute: vi.fn() };
        opened.push(mic);
        return mic;
      },
      send: () => new Promise<void>(() => {}),
      speaker: { prime: vi.fn(), open: () => ({ add: (t: string) => void spoken.push(t), close: vi.fn() }), cancel: vi.fn() },
      online: () => true,
      document: { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() },
      beat: vi.fn(),
      now: () => Date.now(),
      id: () => "id",
    } as TalkDeps),
  );
  const session = createSession(newTalk);
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const open = () => opened.filter((m) => m.stop.mock.calls.length === 0).length;
  return { session, newTalk, opened, open, flush };
}

describe("one conversation for every page", () => {
  it("opens one microphone however often a star is tapped", async () => {
    const s = setup();
    s.session.start();
    s.session.start();
    await s.flush();
    s.session.start();
    expect(s.newTalk).toHaveBeenCalledTimes(1);
    expect(s.open()).toBe(1);
    s.session.end();
  });

  it("tells the pages when it starts and ends", () => {
    const s = setup();
    const seen: boolean[] = [];
    s.session.subscribe(() => seen.push(!!s.session.talk()));
    s.session.start();
    s.session.end();
    expect(seen).toEqual([true, false]);
  });

  it("closes the microphone on end, as on sign-out", async () => {
    const s = setup();
    s.session.start();
    await s.flush();
    s.session.end();
    expect(s.open()).toBe(0);
    expect(s.session.talk()).toBeNull();
  });

  it("starts a new one after the last has finished, still with one microphone", async () => {
    const s = setup();
    s.session.start();
    await s.flush();
    s.opened[0]!.stop.mockClear();
    s.session.talk()!.cancel();
    s.session.end();
    s.session.start();
    await s.flush();
    expect(s.newTalk).toHaveBeenCalledTimes(2);
    s.session.end();
    expect(s.open()).toBeLessThanOrEqual(1);
  });
});
