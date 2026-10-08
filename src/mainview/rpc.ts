import { Electroview } from "electrobun/view";
import type { Bee } from "../shared/bee";
import type { HiveRPC } from "../shared/rpc";

type Listener = (bee: Bee) => void;
const listeners = new Set<Listener>();

export const rpc = Electroview.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {},
    messages: {
      beeUpdated: (bee) => listeners.forEach((l) => l(bee)),
    },
  },
});

new Electroview({ rpc });

// Subscribe to bee changes. Returns an unsubscribe function for useEffect.
export function onBeeUpdated(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
