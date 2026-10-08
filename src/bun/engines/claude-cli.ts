import type { ModelInfo, Usage } from "../../shared/bee";
import type { Engine, EngineEvent, Runtime, StartOptions } from "./types";

// Claude Code in JSON-in, JSON-out mode.
const BASE_ARGS = ["claude", "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"];

let modelsCache: Promise<ModelInfo[]> | null = null;

// Claude Code as a Hive engine. It uses the user's own `claude login`.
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

function start(opts: StartOptions): Runtime {
  const args = [...BASE_ARGS, "--model", opts.model, "--permission-mode", "acceptEdits"];
  if (opts.resumeId) args.push("--resume", opts.resumeId);

  const proc = Bun.spawn(args, { cwd: opts.cwd, stdin: "pipe", stdout: "pipe", stderr: "inherit" });

  function write(msg: unknown) {
    proc.stdin.write(JSON.stringify(msg) + "\n");
    proc.stdin.flush();
  }

  // total_cost_usd is a running total for this process. Hive wants each turn's cost.
  let lastTotalCost = 0;

  (async () => {
    for await (const msg of jsonLines(proc.stdout)) {
      for (const e of toEvents(msg)) {
        if (e.type === "turn_done") {
          const total = e.costUsd;
          e.costUsd = total - lastTotalCost;
          lastTotalCost = total;
        }
        opts.onEvent(e);
      }
    }
  })();

  proc.exited.then((code) => opts.onEvent({ type: "exited", code }));

  let nextId = 0;
  return {
    model: opts.model,
    send(text) {
      write({ type: "user", message: { role: "user", content: text } });
    },
    interrupt() {
      write({ type: "control_request", request_id: `interrupt-${++nextId}`, request: { subtype: "interrupt" } });
    },
    close() {
      proc.kill();
    },
  };
}

// Asks Claude Code which models this account can use.
async function fetchModels(): Promise<ModelInfo[]> {
  const proc = Bun.spawn(BASE_ARGS, { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  proc.stdin.write(
    JSON.stringify({ type: "control_request", request_id: "models", request: { subtype: "initialize" } }) + "\n",
  );
  proc.stdin.flush();
  try {
    for await (const msg of jsonLines(proc.stdout)) {
      if (msg.type === "control_response" && msg.response?.request_id === "models") {
        const models: any[] = msg.response.response?.models ?? [];
        return models.map((m) => ({ id: m.value, name: m.displayName, description: m.description }));
      }
    }
    return [];
  } finally {
    proc.kill();
  }
}

// Turns one Claude Code JSON line into zero or more Hive events.
function toEvents(msg: any): EngineEvent[] {
  switch (msg.type) {
    case "system":
      if (msg.subtype !== "init") return []; // skip hook noise
      return [{ type: "started", sessionId: msg.session_id, model: msg.model }];

    case "assistant":
      return msg.message.content.flatMap((b: any): EngineEvent[] => {
        if (b.type === "text") return [{ type: "text", text: b.text }];
        if (b.type === "tool_use") return [{ type: "tool_call", id: b.id, name: b.name, input: b.input }];
        return [];
      });

    case "user": {
      // Tool results come back as "user" messages.
      const content = msg.message.content;
      if (!Array.isArray(content)) return [];
      return content
        .filter((b: any) => b.type === "tool_result")
        .map((b: any): EngineEvent => ({
          type: "tool_result",
          id: b.tool_use_id,
          output: typeof b.content === "string" ? b.content : JSON.stringify(b.content),
          isError: Boolean(b.is_error),
        }));
    }

    case "result":
      return [{ type: "turn_done", usage: toUsage(msg.usage), costUsd: msg.total_cost_usd ?? 0 }];

    case "rate_limit_event": {
      const w = msg.rate_limit_info?.unifiedWindows;
      if (!w) return [];
      return [{ type: "limits", fiveHour: w.five_hour?.utilization ?? 0, sevenDay: w.seven_day?.utilization ?? 0 }];
    }

    default:
      return [];
  }
}

function toUsage(u: any): Usage {
  return {
    input: u?.input_tokens ?? 0,
    output: u?.output_tokens ?? 0,
    cacheRead: u?.cache_read_input_tokens ?? 0,
    cacheWrite: u?.cache_creation_input_tokens ?? 0,
  };
}

// Yields each JSON line from a byte stream. Skips lines that are not JSON.
async function* jsonLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const decoder = new TextDecoder();
  let buf = "";
  for await (const chunk of stream) {
    buf += decoder.decode(chunk, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg: any;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      yield msg;
    }
  }
}
