const DONE = "butler.theme.dark";

/** Before first paint: this device starts in dark, whatever it saved before Butler's theme. */
export function preferDarkOnce(storage: Pick<Storage, "getItem" | "setItem"> | undefined): void {
  try {
    if (!storage || storage.getItem(DONE)) return;
    storage.setItem("talorys.theme", "dark");
    storage.setItem(DONE, "1");
  } catch {
    /* storage unavailable */
  }
}
