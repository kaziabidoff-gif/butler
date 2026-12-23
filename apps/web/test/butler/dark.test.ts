import { describe, expect, it } from "vitest";
import { preferDarkOnce } from "../../src/butler/darkDefault";

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe("preferDarkOnce", () => {
  it("replaces an old light or system choice with dark", () => {
    for (const old of ["light", "system"]) {
      const s = storage({ "talorys.theme": old });
      preferDarkOnce(s);
      expect(s.getItem("talorys.theme")).toBe("dark");
    }
  });

  it("starts dark on a new device", () => {
    const s = storage();
    preferDarkOnce(s);
    expect(s.getItem("talorys.theme")).toBe("dark");
  });

  it("keeps a choice made afterwards", () => {
    const s = storage();
    preferDarkOnce(s);
    s.setItem("talorys.theme", "light");
    preferDarkOnce(s);
    expect(s.getItem("talorys.theme")).toBe("light");
  });

  it("does nothing when storage is unavailable", () => {
    expect(() => preferDarkOnce(undefined)).not.toThrow();
  });
});
