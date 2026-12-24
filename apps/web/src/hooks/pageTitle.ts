import { APP_NAME } from "@talorys/shared";
import { useEffect } from "react";

/** Sets the browser tab title to "<title> · <app name>". Null leaves it to another component. */
export function usePageTitle(title: string | null): void {
  useEffect(() => {
    if (title !== null) document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
