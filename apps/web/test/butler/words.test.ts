import { describe, expect, it } from "vitest";
import { OWNER_TITLE } from "@talorys/shared";
import { brand } from "../../src/butler/brand";
import { OUR_COMMANDS } from "../../src/butler/commands";
import { translate } from "../../src/lib/i18n/core";

describe("brand", () => {
  it("shows our names wherever a message says Talorys", () => {
    expect(brand("Talorys is unreachable.")).toBe("Grey Fog is unreachable.");
    expect(translate("pl", "pl", "chat.composerPlaceholder")).not.toContain("Talorys");
  });

  it("renames the backup file and sample names", () => {
    expect(brand("as talorys-backup.json")).toBe("as butler-backup.json");
    expect(brand("e.g. GitHub — talorys")).toBe("e.g. GitHub — butler");
  });

  it("never shows a command that would install upstream over Butler", () => {
    const shown = brand("Run `npx create-talorys update` to add it.");
    expect(shown).not.toContain("npx create-talorys");
    expect(shown).toContain(OUR_COMMANDS.update);
    expect(OUR_COMMANDS.resetPassword).toContain("reset-password --dir ../butler-deploy");
  });

  it("leaves internal names and owner text alone", () => {
    expect(brand("This deployment sets TALORYS_MCP=off.")).toContain("TALORYS_MCP");
    expect(translate("en", "en", "memory.forgetMessage", { content: "I like Talorys" })).toContain("I like Talorys");
  });

  it("keeps the owner's title in one shared constant", () => {
    expect(OWNER_TITLE).toBe("Mr. Fool");
  });
});
