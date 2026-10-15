import { useEffect, useState } from "react";
import type { PlanLimits, ProviderId } from "../../../shared/bee";
import { onLimitsUpdated, rpc } from "@/rpc";

// The latest plan use per provider, kept in sync with Bun. Coming back to the
// window asks Bun again, since most other use happens in other apps.
export function useLimits() {
  const [limits, setLimits] = useState<Partial<Record<ProviderId, PlanLimits>>>({});

  useEffect(() => {
    rpc.request.listLimits({}).then((list) =>
      // Updates that came in while we waited are newer, so they win.
      setLimits((prev) => ({ ...Object.fromEntries(list.map((l) => [l.provider, l])), ...prev })),
    );
    const onFocus = () => rpc.request.listLimits({});
    window.addEventListener("focus", onFocus);
    const off = onLimitsUpdated((l) => setLimits((prev) => ({ ...prev, [l.provider]: l })));
    return () => {
      window.removeEventListener("focus", onFocus);
      off();
    };
  }, []);

  return Object.values(limits);
}
