import type { SettingsService } from "../services/settings";

const DONE = "butler.theme.dark";

/**
 * Butler starts in dark. An older saved "system" or "light" was never a choice about
 * this look, so it is replaced once; Light and System chosen afterwards are kept.
 */
export function preferDarkTheme(settings: SettingsService): void {
  if (settings.getJson(DONE)) return;
  // Only the theme: writing the merged settings would freeze the installer's defaults.
  settings.setJson("app.settings", { ...settings.raw(), theme: "dark" });
  settings.setJson(DONE, true);
}
