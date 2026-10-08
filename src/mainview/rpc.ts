import { Electroview } from "electrobun/view";
import type { Bee, PlanLimits } from "../shared/bee";
import type { HiveRPC } from "../shared/rpc";

const beeListeners = new Set<(bee: Bee) => void>();
const limitsListeners = new Set<(limits: PlanLimits) => void>();

export const rpc = Electroview.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {},
    messages: {
      beeUpdated: (bee) => beeListeners.forEach((l) => l(bee)),
      limitsUpdated: (limits) => limitsListeners.forEach((l) => l(limits)),
    },
  },
});

new Electroview({ rpc });

// Subscribe to bee changes. Returns an unsubscribe function for useEffect.
export function onBeeUpdated(l: (bee: Bee) => void) {
  beeListeners.add(l);
  return () => {
    beeListeners.delete(l);
  };
}

// Subscribe to plan limit changes. Returns an unsubscribe function for useEffect.
export function onLimitsUpdated(l: (limits: PlanLimits) => void) {
  limitsListeners.add(l);
  return () => {
    limitsListeners.delete(l);
  };
}
