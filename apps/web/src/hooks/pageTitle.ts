import { brand } from "../butler/brand";
import { useEffect } from "react";
import { useSettings } from "./queries";

/** Sets the browser tab title to "<title> · <agent name>". Null leaves it to another component. */
export function usePageTitle(title: string | null): void {
  const agentName = brand(useSettings().data?.agentName ?? "Butler");
  useEffect(() => {
    if (title !== null) document.title = `${title} · ${agentName}`;
  }, [title, agentName]);
}
