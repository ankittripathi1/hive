import { Electroview } from "electrobun/view";
import type { BeeEvent } from "../bun/engines/types";
import type { HiveRPC } from "../shared/rpc";

type Listener = (beeId: string, event: BeeEvent) => void;
const listeners = new Set<Listener>();

export const rpc = Electroview.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {},
    messages: {
      beeEvent: ({ beeId, event }) => listeners.forEach((l) => l(beeId, event)),
    },
  },
});

new Electroview({ rpc });

export function onBeeEvent(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
