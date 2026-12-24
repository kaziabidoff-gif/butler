/** Tells the star which tasks need the owner. */
import { useEffect } from "react";
import { useToday } from "../../hooks/queries";
import { needsFrom } from "./signs";
import { useSky } from "./Sky";

export function SkySignals() {
  const { star } = useSky();
  const { data } = useToday();
  const overdue = !!data?.counts.overdue;

  useEffect(() => {
    if (!star || !data) return;
    const { overdue: late, today, upcoming } = data.tasks;
    star.signs(needsFrom([...data.focus, ...late, ...today, ...upcoming], data.projects, Date.now()));
  }, [star, data]);
  // Only on a change: telling it again would start the red light over.
  useEffect(() => star?.overdue(overdue), [star, overdue]);
  return null;
}
