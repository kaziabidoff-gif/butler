import { describe, expect, it } from "vitest";
import { preferDarkTheme } from "../../src/butler/theme";
import { inAgent, loggedIn } from "../helpers";

describe("preferDarkTheme", () => {
  it("starts an installation in dark", async () => {
    const owner = await loggedIn();
    const { settings } = await owner.json("/api/settings");
    expect(settings.theme).toBe("dark");
  });

  it("replaces an old saved theme once, then keeps the owner's choice", async () => {
    const owner = await loggedIn();
    await owner.json("/api/settings", { method: "PATCH", body: { theme: "light" } });
    await inAgent(async (agent) => {
      preferDarkTheme(agent.services.settings);
    });
    expect((await owner.json("/api/settings")).settings.theme).toBe("light");
  });

  it("changes only the theme of what was saved", async () => {
    await inAgent(async (agent) => {
      const settings = agent.services.settings;
      settings.delete("butler.theme.dark");
      settings.setJson("app.settings", { theme: "system", language: "pl" });
      preferDarkTheme(settings);
      expect(settings.raw()).toEqual({ theme: "dark", language: "pl" });
    });
  });
});
