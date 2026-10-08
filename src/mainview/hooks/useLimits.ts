import { useEffect, useState } from "react";
import type { PlanLimits, ProviderId } from "../../shared/bee";
import { onLimitsUpdated, rpc } from "../rpc";

// The latest plan use per provider, kept in sync with Bun.
export function useLimits() {
  const [limits, setLimits] = useState<Partial<Record<ProviderId, PlanLimits>>>({});

  useEffect(() => {
    rpc.request.listLimits({}).then((list) =>
      // Updates that came in while we waited are newer, so they win.
      setLimits((prev) => ({ ...Object.fromEntries(list.map((l) => [l.provider, l])), ...prev })),
    );
    return onLimitsUpdated((l) => setLimits((prev) => ({ ...prev, [l.provider]: l })));
  }, []);

  return Object.values(limits);
}
