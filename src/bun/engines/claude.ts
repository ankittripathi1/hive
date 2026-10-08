import {
  query,
  type SDKMessage,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import type { ModelInfo, Usage } from "../../shared/bee";
import type { Engine, EngineEvent, Runtime, StartOptions } from "./types";

// The user's own `claude`, so Hive runs the same version and login as their
// terminal. If it's missing, the SDK falls back to its bundled copy.
const CLAUDE_PATH = Bun.which("claude") ?? undefined;

let modelsCache: Promise<ModelInfo[]> | null = null;

// Claude Code as a Hive engine, driven through the Claude Agent SDK.
// It uses the user's own `claude login`, so no API key is needed.
export const claudeEngine: Engine = {
  id: "claude",
  name: "Claude Code",
  listModels() {
    // On failure, drop the cache so the next call tries again.
    modelsCache ??= fetchModels().catch((err) => {
      console.error("Could not list Claude models:", err);
      modelsCache = null;
      return [];
    });
    return modelsCache;
  },
  start,
};

// Starts one Claude Code session. Messages pushed with send() go in as user
// turns. Everything Claude Code says comes back through opts.onEvent.
function start(opts: StartOptions): Runtime {
  const input = new InputQueue();
  const q = query({
    prompt: input,
    options: {
      cwd: opts.cwd,
      model: opts.model,
      resume: opts.resumeId,
      permissionMode: "acceptEdits",
      pathToClaudeCodeExecutable: CLAUDE_PATH,
    },
  });

  // total_cost_usd is a running total for this session. Hive wants each turn's cost.
  let lastTotalCost = 0;

  (async () => {
    try {
      for await (const msg of q) {
        for (const e of toEvents(msg)) {
          if (e.type === "turn_done") {
            const total = e.costUsd;
            e.costUsd = total - lastTotalCost;
            lastTotalCost = total;
          }
          opts.onEvent(e);
        }
      }
      opts.onEvent({ type: "exited", code: 0 });
    } catch (err) {
      console.error("Claude session stopped with an error:", err);
      opts.onEvent({ type: "exited", code: 1 });
    }
  })();

  return {
    send(text) {
      input.push(text);
    },
    setModel(model) {
      q.setModel(model).catch((err) =>
        console.error("Could not switch model:", err),
      );
    },
    interrupt() {
      q.interrupt().catch((err) => console.error("Could not interrupt:", err));
    },
    close() {
      q.close();
    },
  };
}

// Asks Claude Code which models this account can use. It opens a session,
// reads the list, and closes it before any message is sent.
async function fetchModels(): Promise<ModelInfo[]> {
  const q = query({
    prompt: new InputQueue(),
    options: { pathToClaudeCodeExecutable: CLAUDE_PATH },
  });
  try {
    const models = await q.supportedModels();
    return (
      models
        // "default" is another name for one of the other models, so it would show twice.
        .filter((m) => m.value !== "default")
        .map((m) => ({
          id: m.value,
          name: m.displayName,
          description: m.description,
        }))
    );
  } finally {
    q.close();
  }
}

// Turns one SDK message into zero or more Hive events. Messages Hive doesn't
// show yet (hooks, status, partial text) turn into nothing.
function toEvents(msg: SDKMessage): EngineEvent[] {
  switch (msg.type) {
    case "system":
      if (msg.subtype !== "init") return [];
      return [{ type: "started", sessionId: msg.session_id, model: msg.model }];

    case "assistant":
      return msg.message.content.flatMap((b): EngineEvent[] => {
        if (b.type === "text") return [{ type: "text", text: b.text }];
        if (b.type === "tool_use")
          return [
            { type: "tool_call", id: b.id, name: b.name, input: b.input },
          ];
        return [];
      });

    case "user": {
      // Tool results come back as "user" messages.
      const content = msg.message.content;
      if (typeof content === "string") return [];
      return content.flatMap((b): EngineEvent[] => {
        if (b.type !== "tool_result") return [];
        const output =
          typeof b.content === "string"
            ? b.content
            : JSON.stringify(b.content ?? "");
        return [
          {
            type: "tool_result",
            id: b.tool_use_id,
            output,
            isError: Boolean(b.is_error),
          },
        ];
      });
    }

    case "result":
      return [
        {
          type: "turn_done",
          usage: toUsage(msg.usage),
          costUsd: msg.total_cost_usd,
        },
      ];

    case "rate_limit_event": {
      // The SDK types leave out unifiedWindows, but Claude Code sends it with
      // the use of every window, from 0 to 1.
      const info = msg.rate_limit_info as {
        unifiedWindows?: Record<string, { utilization?: number }>;
      };
      const w = info.unifiedWindows;
      if (!w) return [];
      return [
        {
          type: "limits",
          fiveHour: w.five_hour?.utilization ?? 0,
          sevenDay: w.seven_day?.utilization ?? 0,
        },
      ];
    }

    default:
      return [];
  }
}

function toUsage(u: {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}): Usage {
  return {
    input: u.input_tokens,
    output: u.output_tokens,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
}

// The SDK reads user turns from an async iterable. This one lets Hive push a
// message whenever the user sends one, and waits while it's empty.
class InputQueue implements AsyncIterable<SDKUserMessage> {
  private items: SDKUserMessage[] = [];
  private wake: (() => void) | null = null;

  push(text: string) {
    this.items.push({
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
    });
    this.wake?.();
    this.wake = null;
  }

  async *[Symbol.asyncIterator]() {
    while (true) {
      while (this.items.length) yield this.items.shift()!;
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }
}
