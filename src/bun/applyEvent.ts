import type { Bee, Usage } from "../shared/bee";
import type { EngineEvent } from "./engines/types";

// Returns the bee after one engine event. Pure, so it's easy to test.
// Same idea as applyHarnessEvent() in monocode's apply.ts.
export function applyEvent(bee: Bee, e: EngineEvent): Bee {
  switch (e.type) {
    case "started":
      return { ...bee, providerSessionId: e.sessionId };
    case "text":
      return { ...bee, blocks: [...bee.blocks, { kind: "text", text: e.text }] };
    case "tool_call":
      return { ...bee, blocks: [...bee.blocks, { kind: "tool", id: e.id, name: e.name, input: e.input }] };
    case "tool_result":
      return {
        ...bee,
        blocks: bee.blocks.map((b) =>
          b.kind === "tool" && b.id === e.id ? { ...b, output: e.output, isError: e.isError } : b,
        ),
      };
    case "turn_done":
      return { ...bee, busy: false, usage: addUsage(bee.usage, e.usage), costUsd: bee.costUsd + e.costUsd };
    case "limits":
      return { ...bee, limits: { fiveHour: e.fiveHour, sevenDay: e.sevenDay } };
    case "exited":
      return { ...bee, busy: false };
  }
}

function addUsage(a: Usage, b: Usage): Usage {
  return {
    input: a.input + b.input,
    output: a.output + b.output,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
  };
}
