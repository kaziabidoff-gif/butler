import { useState } from "react";
import { ConfirmDialog } from "../components/ui";
import { WORDS } from "./words";

/** For deletes that happened on one tap: asks first. `ask` takes the question and what to run. */
export function useConfirmDelete() {
  const [pending, setPending] = useState<{ title: string; run: () => void } | null>(null);
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      title={pending?.title ?? ""}
      message={WORDS.noUndo}
      confirmLabel={pending?.title}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        pending?.run();
        setPending(null);
      }}
    />
  );
  return { ask: (title: string, run: () => void) => setPending({ title, run }), dialog };
}
