import type { Bee, Block, Usage } from "../shared/bee";
import type { EngineEvent } from "./engines/types";

// Takes a bee and one event from its CLI, and returns the updated bee:
// new text and tool blocks go on the transcript, a finished turn adds its
// tokens and cost to the totals and clears busy. It never changes the bee
// it was given, so it's easy to test.
export function applyEvent(bee: Bee, e: EngineEvent): Bee {
  switch (e.type) {
    case "started":
      return { ...bee, providerSessionId: e.sessionId };
    case "message_sent":
      return {
        ...bee,
        blocks: bee.blocks.map((b) =>
          b.kind === "user" && b.id === e.messageId ? { ...b, nativeId: e.nativeId } : b,
        ),
      };
    case "text":
      return { ...bee, blocks: [...bee.blocks, { kind: "text", text: e.text }] };
    case "text_delta":
      return bee; // BeeManager streams it to the UI; the "text" event saves it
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
              ...finishActivity(closeTools(bee.blocks)),
              {
                kind: "note",
                text: "The provider finished without confirming compaction. Context may be unchanged.",
              },
            ]
          : finishActivity(closeTools(bee.blocks)),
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
        blocks: finishActivity(closeTools(bee.blocks)),
        permissionRequests: [],
      };
  }
}

// A steering message ends the preceding response segment; completion ends the last.
export function finishActivity(blocks: Block[], finishedAt = Date.now()): Block[] {
  const index = blocks.findLastIndex((block) => block.kind === "user" || block.kind === "report");
  const block = blocks[index];
  if (!block || (block.kind !== "user" && block.kind !== "report") || !block.activity || block.activity.finishedAt !== undefined) return blocks;
  const activity = { ...block.activity, finishedAt };
  return blocks.map((entry, i) => i === index ? { ...block, activity } : entry);
}

// Once a turn is over no tool is still running. A call that never got its
// result (the turn was stopped, a call was rejected, or Hive quit mid-turn)
// is marked as stopped, so the transcript doesn't spin on it forever.
export function closeTools(blocks: Block[]): Block[] {
  if (!blocks.some((b) => b.kind === "tool" && b.output === undefined)) return blocks;
  return blocks.map((b) =>
    b.kind === "tool" && b.output === undefined
      ? { ...b, output: "Stopped before it finished.", isError: true }
      : b,
  );
}

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    input: a.input + b.input,
    output: a.output + b.output,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
  };
}
