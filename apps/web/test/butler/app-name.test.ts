import { readdirSync, readFileSync } from "node:fs";
import { APP_NAME } from "@talorys/shared";
import { describe, expect, it } from "vitest";
import { fillAppName } from "../../app-name.plugin";
import { translate } from "../../src/lib/i18n/core";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

describe("the app's name", () => {
  it("is Grey Fog", () => {
    expect(APP_NAME).toBe("Grey Fog");
  });

  it.each(["index.html", "public/manifest.webmanifest", "public/sw.js"])("is filled into %s", (file) => {
    const source = read(file);
    expect(source).toContain("%APP_NAME%");
    expect(source).not.toMatch(/Grey Fog|>Butler<|"Butler"/);
    expect(fillAppName(source)).toContain(APP_NAME);
    expect(fillAppName(source)).not.toContain("%APP_NAME%");
  });

  it("is written out in one source file only", () => {
    const holders = ["src", "../agent/src", "../../packages/shared/src"].flatMap((dir) =>
      (readdirSync(new URL(`${dir}/`, root), { recursive: true }) as string[])
        .filter((name) => /\.tsx?$/.test(name) && read(`${dir}/${name}`).includes("Grey Fog"))
        .map((name) => name),
    );
    expect(holders).toEqual(["butler/app.ts"]);
  });

  it("names the app in messages about the app", () => {
    expect(translate("en", "en", "common.unreachable")).toBe(`${APP_NAME} is unreachable.`);
    expect(translate("en", "en", "settings.sectionAbout")).toBe(`About ${APP_NAME}`);
  });

  it("keeps Butler where the assistant is meant", () => {
    expect(translate("en", "en", "chat.composerPlaceholder")).toBe("Ask Butler anything…");
    expect(translate("en", "en", "today.ask")).toBe("Ask Butler");
    expect(translate("pl", "pl", "chat.disclaimer")).toContain("Butler");
  });
});
