import type { Bee, BeeEvent, Usage } from "./types";

type Options = {
  cwd: string;
  model: string;
  resume?: string;
  onEvent: (e: BeeEvent) => void;
}

export function startClaudeBee(opts: Options): Bee {
  const args = [
    "claude", "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--model", opts.model,
    "--permission-mode", "acceptEdits",
  ]

  if (opts.resume) args.push("--resume", opts.resume);

  const proc = Bun.spawn(args, {
    cwd: opts.cwd,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit"
  });

  readLines(proc.stdout, (line) => {
    let msg: any;
    try {
      msg = JSON.parse(line)
    } catch {
      return;
    }
    for (const e of toEvents(msg)) opts.onEvent(e);
  });

  proc.exited.then((code) => opts.onEvent({ type: "exited", code }))

  return {
    send(text: string) {
      const msg = {
        type: "user", message: { role: "user", content: text }
      }
      proc.stdin.write(JSON.stringify(msg) + "\n");
      proc.stdin.flush();
    },
    stop() {
      proc.kill()
    }
  };
}

function toEvents(msg: any): BeeEvent[] {
  switch (msg.type) {
    case "system":
      if (msg.subtype !== "init") return [];
      return [{ type: "started", sessionId: msg.session_id, model: msg.model }];
    case "assistant":
      return msg.message.content.flatMap((b: any): BeeEvent[] => {
        if (b.type === "text") return [{ type: "text", text: b.text }];
        if (b.type === "tool_use")
          return [{ type: "tool_call", id: b.id, name: b.name, input: b.input }]
        return [];
      });
    case "user": {
      const content = msg.message.content;
      if (!Array.isArray(content)) return [];
      return content
        .filter((b: any) => b.type === "tool_result")
        .map((b: any): BeeEvent => ({
          type: "tool_result",
          id: b.tool_use_id,
          output: typeof b.content === "string" ? b.content : JSON.stringify(b.content),
          isError: Boolean(b.is_error),
        }));
    }

    case "result":
      return [{ type: "turn_done", usage: toUsage(msg.usage), costUsd: msg.total_cost_usd ?? null }];

    case "rate_limit_reset": {
      const w = msg.rate_limit_info?.unifiedWindows;
      if (!w) return []
      return [{ type: "limits", fiveHour: w.fiveHour?.utilization ?? 0, sevenDay: w.sevenDay?.utilization ?? 0 }]
    }

    default:
      return [];
  }
}

function toUsage(u: any): Usage {
  return {
    input: u?.input_tokens ?? 0,
    output: u?.output_tokens ?? 0,
    cacheRead: u?.cache_read_intput_tokens ?? 0,
    cacheWrite: u?.cache_creation_input_tokens ?? 0,
  };
}

async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void) {
  const decoder = new TextDecoder();
  let buf = ""
  for await (const chunk of stream) {
    buf += decoder.decode(chunk, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onLine(line);
    }
  }
}
