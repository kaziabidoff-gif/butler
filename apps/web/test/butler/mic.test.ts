import { afterEach, describe, expect, it, vi } from "vitest";
import { openMic } from "../../src/butler/talk/browser";

function fakeBrowser({ failWorklet = false } = {}) {
  const track = { stop: vi.fn() };
  const context = {
    sampleRate: 48_000,
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    audioWorklet: { addModule: vi.fn(async () => { if (failWorklet) throw new Error("no"); }) },
    createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
  };
  const node = { port: { onmessage: null as ((e: { data: Float32Array }) => void) | null, close: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  const made: string[] = [];
  // Stand-ins for constructors: `new` on them gives the fakes above.
  class Context {
    constructor() {
      made.push("context");
      Object.assign(this, context);
    }
  }
  class Node {
    port = node.port;
    connect = node.connect;
    disconnect = node.disconnect;
  }
  vi.stubGlobal("window", { AudioContext: Context, AudioWorkletNode: Node });
  vi.stubGlobal("AudioWorkletNode", Node);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => { made.push("stream"); return { getTracks: () => [track] }; }) } });
  return { track, context, node, made };
}

afterEach(() => vi.unstubAllGlobals());

describe("the microphone", () => {
  it("prepares sound inside the tap, then passes samples on", async () => {
    const b = fakeBrowser();
    const onSamples = vi.fn();
    const opening = openMic(onSamples);
    expect(b.made[0]).toBe("context");
    expect(b.context.resume).toHaveBeenCalled();
    await opening;
    b.node.port.onmessage!({ data: new Float32Array(4) });
    expect(onSamples).toHaveBeenCalledWith(expect.any(Float32Array), 48_000);
  });

  it("releases the microphone completely when stopped", async () => {
    const b = fakeBrowser();
    (await openMic(vi.fn())).stop();
    expect(b.track.stop).toHaveBeenCalled();
    expect(b.context.close).toHaveBeenCalled();
    expect(b.node.port.onmessage).toBeNull();
  });

  it("releases it if setting up fails halfway", async () => {
    const b = fakeBrowser({ failWorklet: true });
    await expect(openMic(vi.fn())).rejects.toThrow();
    expect(b.track.stop).toHaveBeenCalled();
    expect(b.context.close).toHaveBeenCalled();
  });

  it("says when the browser cannot record", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    await expect(openMic(vi.fn())).rejects.toMatchObject({ name: "NotSupportedError" });
  });
});
