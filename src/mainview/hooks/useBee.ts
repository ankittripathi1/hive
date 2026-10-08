import { useEffect, useState } from "react";
import type { BeeEvent, Usage } from "../../bun/engines/types";
import { onBeeEvent, rpc } from "../rpc";

const emptyUsage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

// One bee's state (transcript and stats) plus actions to start, steer and stop it.
export function useBee() {
  const [beeId, setBeeId] = useState<string | null>(null);
  const [events, setEvents] = useState<BeeEvent[]>([]);
  const [usage, setUsage] = useState<Usage>(emptyUsage);
  const [costUsd, setCostUsd] = useState<number | null>(null);

  // Return the unsubscribe function, or StrictMode subscribes twice
  // and every event shows up twice.
  useEffect(
    () =>
      onBeeEvent((_beeId, e) => {
        setEvents((prev) => [...prev, e]);
        if (e.type === "turn_done") {
          setUsage(e.usage);
          setCostUsd(e.costUsd);
        }
        if (e.type === "exited") setBeeId(null);
      }),
    [],
  );

  async function start(cwd: string, model: string, task: string) {
    setEvents([]);
    setUsage(emptyUsage);
    setCostUsd(null);
    const res = await rpc.request.startBee({ cwd, model, task });
    setBeeId(res.beeId);
  }

  async function steer(text: string) {
    if (beeId) await rpc.request.sendToBee({ beeId, text });
  }

  async function stop() {
    if (beeId) await rpc.request.stopBee({ beeId });
  }

  return {
    beeId,
    running: beeId !== null,
    events,
    usage,
    costUsd,
    start,
    steer,
    stop,
  };
}
