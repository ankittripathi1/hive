import { useEffect, useState } from "react";
import type { Bee } from "../../../shared/bee";
import { onBeeDeleted, onBeeDraft, onBeeUpdated, rpc } from "@/rpc";

// The reply one bee is still writing, or "" when it isn't writing.
export function useBeeDraft(beeId: string | undefined) {
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setDraft("");
    if (!beeId) return;
    return onBeeDraft((id, text) => {
      if (id === beeId) setDraft(text);
    });
  }, [beeId]);

  return draft;
}

// All bees, kept in sync with Bun. Bun owns the data; this is a copy for drawing.
export function useBees() {
  const [bees, setBees] = useState<Record<string, Bee>>({});

  useEffect(() => {
    rpc.request.listBees({}).then((list) =>
      // Updates that came in while we waited are newer, so they win.
      setBees((prev) => ({ ...Object.fromEntries(list.map((b) => [b.id, b])), ...prev })),
    );
    const offUpdated = onBeeUpdated((bee) => setBees((prev) => ({ ...prev, [bee.id]: bee })));
    const offDeleted = onBeeDeleted((beeId) =>
      setBees((prev) => {
        const { [beeId]: _gone, ...rest } = prev;
        return rest;
      }),
    );
    return () => {
      offUpdated();
      offDeleted();
    };
  }, []);

  return bees;
}
