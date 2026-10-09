import type { Bee, Usage } from "../shared/bee";
import type { EngineEvent } from "./engines/types";

// Takes a bee and one event from its CLI, and returns the updated bee:
// new text and tool blocks go on the transcript, a finished turn adds its
// tokens and cost to the totals and clears busy. It never changes the bee
// it was given, so it's easy to test.
export function applyEvent(bee: Bee, e: EngineEvent): Bee {
  switch (e.type) {
    case "started":
      return { ...bee, providerSessionId: e.sessionId };
    case "text":
      return { ...bee, blocks: [...bee.blocks, { kind: "text", text: e.text }] };
    case "tool_call":
      return {
        ...bee,
        blocks: [...bee.blocks, { kind: "tool", id: e.id, name: e.name, input: e.input }],
      };
    case "tool_result":
      return {
        ...bee,
        blocks: bee.blocks.map((b) =>
          b.kind === "tool" && b.id === e.id ? { ...b, output: e.output, isError: e.isError } : b,
        ),
      };
    case "context":
      return { ...bee, context: e.context };
    case "compaction":
      return e.phase === "started"
        ? { ...bee, busy: true, compacting: true }
        : {
            ...bee,
            compacting: false,
            context: undefined,
            blocks: [
              ...bee.blocks,
              {
                kind: "note",
                text: "Context compacted by the provider. Full transcript preserved.",
              },
            ],
          };
    case "turn_done":
      return {
        ...bee,
        busy: false,
        compacting: false,
        blocks: bee.compacting
          ? [
              ...bee.blocks,
              {
                kind: "note",
                text: "The provider finished without confirming compaction. Context may be unchanged.",
              },
            ]
          : bee.blocks,
        usage: addUsage(bee.usage, e.usage),
        costUsd: bee.costUsd + e.costUsd,
      };
    case "limits":
      return bee; // account-wide, BeeManager keeps it outside the bee
    case "exited":
      return {
        ...bee,
        busy: false,
        compacting: false,
        permissionRequests: [],
      };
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
