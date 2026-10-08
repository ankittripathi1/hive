import { z } from "zod";
import type { Access, ImageRef, ModelInfo, Usage } from "../../shared/bee";
import type { Engine, EngineEvent, HiveTool, Runtime, StartOptions } from "./types";

type RpcId = number | string;
type RpcMessage = {
  id?: RpcId;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string };
};
type Turn = { id: string; status: string; error?: { message: string } | null };
type ThreadResponse = { thread: { id: string }; model: string };
type ModelPage = {
  data: {
    model: string;
    displayName: string;
    description: string;
    supportedReasoningEfforts?: { reasoningEffort: string }[];
    defaultReasoningEffort?: string;
  }[];
  nextCursor: string | null;
};
type Tokens = { inputTokens: number; outputTokens: number; cachedInputTokens: number };
type Item = {
  id: string;
  type: string;
  text?: string;
  command?: string;
  cwd?: string;
  changes?: { path: string; kind: unknown; diff: string }[];
  tool?: string;
  arguments?: unknown;
  status?: string;
  aggregatedOutput?: string | null;
  exitCode?: number | null;
  result?: unknown;
  error?: unknown;
  success?: boolean | null;
  contentItems?: unknown;
  [key: string]: unknown;
};
type Approval = {
  threadId: string;
  itemId: string;
  reason?: string | null;
  command?: string | null;
  cwd?: string | null;
  grantRoot?: string | null;
};

let modelsCache: Promise<ModelInfo[]> | null = null;

// Codex as a Hive engine, driven through `codex app-server` (JSON-RPC over
// stdio). It runs the user's Codex CLI and uses its saved login.
export const codexEngine: Engine = {
  id: "codex",
  name: "Codex",
  // Shares the model list across callers and clears it after a failure.
  listModels() {
    modelsCache ??= fetchModels().catch((err) => {
      console.error("Could not list Codex models:", err);
      modelsCache = null;
      return [];
    });
    return modelsCache;
  },
  start,
  fetchLimits,
};

type RateWindow = { usedPercent: number; resetsAt?: number | null } | null | undefined;

// Reads the plan's usage with account/rateLimits/read, from a short-lived
// server. Primary is the 5-hour window, secondary the weekly one. Codex
// gives reset times in seconds.
async function fetchLimits() {
  const server = new AppServer();
  try {
    await server.initialize();
    const { rateLimits } = await server.request<{ rateLimits: { primary?: RateWindow; secondary?: RateWindow } }>(
      "account/rateLimits/read",
      {},
    );
    const { primary, secondary } = rateLimits;
    if (!primary && !secondary) return null;
    return {
      fiveHour: fraction(primary?.usedPercent ?? 0),
      sevenDay: fraction(secondary?.usedPercent ?? 0),
      fiveHourResetsAt: primary?.resetsAt ? primary.resetsAt * 1000 : undefined,
      sevenDayResetsAt: secondary?.resetsAt ? secondary.resetsAt * 1000 : undefined,
    };
  } catch {
    return null;
  } finally {
    server.close();
  }
}

// Reads every model page, then closes the short-lived server.
async function fetchModels(): Promise<ModelInfo[]> {
  const server = new AppServer();
  try {
    await server.initialize();
    const models: ModelInfo[] = [];
    let cursor: string | null = null;
    do {
      const page: ModelPage = await server.request("model/list", { cursor });
      models.push(...page.data.map((m) => ({
        id: m.model, name: m.displayName, description: m.description,
        efforts: m.supportedReasoningEfforts?.map((e) => e.reasoningEffort),
        defaultEffort: m.defaultReasoningEffort,
      })));
      cursor = page.nextCursor;
    } while (cursor);
    return models;
  } finally {
    server.close();
  }
}

// Starts or resumes one thread and keeps its server alive between turns.
function start(opts: StartOptions): Runtime {
  let model = opts.model;
  let effort = opts.effort;
  let access = opts.access;
  const tools = opts.extras?.tools ?? [];
  const extraDirs = opts.extras?.extraDirs ?? [];
  let threadId: string | null = opts.resumeId ?? null;
  let turnId: string | null = null;
  let completedTurnId: string | null = null;
  let total: Tokens = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  let baseline = total;
  let pumping = false;
  let ready = false;
  let interruptPending = false;
  let closed = false;
  let fiveHour = 0;
  let sevenDay = 0;
  const input: { text: string; images: ImageRef[] }[] = [];
  const items = new Map<string, Item>();
  const approvals = new Map<RpcId, AbortController>();
  const server = new AppServer(opts.cwd, onMessage, onExit);

  // Cancels permission prompts when a turn or the process ends.
  function abortApprovals() {
    for (const controller of approvals.values()) controller.abort();
    approvals.clear();
  }

  // Reports a process exit once and releases pending permission prompts.
  function onExit(code: number) {
    closed = true;
    abortApprovals();
    opts.onEvent({ type: "exited", code });
  }

  // Stops the session after a transport or start failure.
  function fail(err: unknown) {
    if (closed) return;
    console.error("Codex session stopped with an error:", err);
    closed = true;
    abortApprovals();
    server.close();
  }

  // Routes server notifications and approval requests into Hive events.
  function onMessage(msg: RpcMessage) {
    if (msg.id !== undefined) {
      void (msg.method === "item/tool/call" ? runTool(msg) : approve(msg)).catch(fail);
      return;
    }
    if (msg.method === "account/rateLimits/updated") {
      const { rateLimits } = msg.params as {
        rateLimits: { primary?: { usedPercent: number } | null; secondary?: { usedPercent: number } | null };
      };
      if (rateLimits.primary) fiveHour = fraction(rateLimits.primary.usedPercent);
      if (rateLimits.secondary) sevenDay = fraction(rateLimits.secondary.usedPercent);
      opts.onEvent({ type: "limits", fiveHour, sevenDay });
      return;
    }
    const params = msg.params as { threadId?: string } | undefined;
    if (!threadId || params?.threadId !== threadId) return;
    switch (msg.method) {
      case "turn/started": {
        const { turn } = msg.params as { turn: Turn };
        turnId = turn.id;
        baseline = total;
        items.clear();
        if (interruptPending) void interruptTurn();
        break;
      }
      case "thread/tokenUsage/updated": {
        const { tokenUsage } = msg.params as { tokenUsage: { total: Tokens } };
        total = tokenUsage.total;
        break;
      }
      case "item/started":
      case "item/completed": {
        const { item } = msg.params as { item: Item };
        items.set(item.id, item);
        for (const event of itemEvents(item, msg.method === "item/completed")) opts.onEvent(event);
        break;
      }
      case "serverRequest/resolved": {
        const { requestId } = msg.params as { requestId: RpcId };
        approvals.get(requestId)?.abort();
        approvals.delete(requestId);
        break;
      }
      case "turn/completed": {
        const { turn } = msg.params as { turn: Turn };
        completedTurnId = turn.id;
        if (turn.error) console.error("Codex turn failed:", turn.error.message);
        turnId = null;
        interruptPending = false;
        abortApprovals();
        opts.onEvent({ type: "turn_done", usage: turnUsage(total, baseline), costUsd: 0 });
        void pump().catch(fail);
        break;
      }
    }
  }

  // Runs one of Hive's tools for Codex and sends back its text. An error
  // goes back as a failed call, so Codex can read it and try again.
  async function runTool(msg: RpcMessage) {
    const { tool, arguments: args } = msg.params as { tool: string; arguments: unknown };
    const found = tools.find((t) => t.name === tool);
    let text: string;
    let success = true;
    try {
      if (!found) throw new Error(`No Hive tool named ${tool}`);
      text = await found.run(z.object(found.input).parse(args ?? {}));
    } catch (err) {
      text = `Error: ${(err as Error).message}`;
      success = false;
    }
    if (!closed) server.write({ id: msg.id, result: { contentItems: [{ type: "inputText", text }], success } });
  }

  // Asks Hive for command or file approval and replies using Codex's decision names.
  async function approve(msg: RpcMessage) {
    const id = msg.id!;
    const command = msg.method === "item/commandExecution/requestApproval";
    if (!command && msg.method !== "item/fileChange/requestApproval") {
      server.write({ id, error: { code: -32601, message: `Unsupported request: ${msg.method}` } });
      return;
    }
    const params = msg.params as Approval;
    const controller = new AbortController();
    approvals.set(id, controller);
    try {
      const answer = await opts.askPermission({
        id: params.itemId,
        toolName: command ? "shell" : "apply_patch",
        title: command ? "Codex wants to run a command" : "Codex wants to change files",
        description: params.reason ?? (command ? params.command ?? undefined : "Approve the proposed file changes"),
        input: command ? { command: params.command, cwd: params.cwd } : {
          changes: items.get(params.itemId)?.changes ?? [], grantRoot: params.grantRoot,
        },
        canAlwaysAllow: true,
      }, controller.signal);
      if (!controller.signal.aborted && !closed) server.write({
        id, result: { decision: answer === "always" ? "acceptForSession" : answer === "allow" ? "accept" : "decline" },
      });
    } catch (err) {
      if (!controller.signal.aborted && !closed) {
        console.error("Could not ask for Codex approval:", err);
        server.write({ id, result: { decision: "decline" } });
      }
    } finally {
      approvals.delete(id);
    }
  }

  // Serializes sends while a turn starts. Active turns accept input through turn/steer.
  async function pump() {
    if (pumping || !ready || !threadId || closed) return;
    pumping = true;
    try {
      while (input.length && !closed) {
        const next = input.shift()!;
        // Codex reads images straight from their saved files.
        const content = [
          ...next.images.map((img) => ({ type: "localImage", path: img.path })),
          ...(next.text.trim() ? [{ type: "text", text: next.text, text_elements: [] }] : []),
        ];
        if (turnId) {
          const active = turnId;
          try {
            await server.request("turn/steer", { threadId, expectedTurnId: active, input: content });
          } catch (err) {
            // If the turn finished during steering, this input belongs to the next turn.
            if (turnId === active) throw err;
            input.unshift(next);
          }
        } else {
          baseline = total;
          const { turn } = await server.request<{ turn: Turn }>("turn/start", {
            threadId, model, input: content,
            // null leaves the effort as it was. The UI always picks a real
            // level for Codex, since its models report their default.
            effort: effort ?? null,
            ...accessPolicy(access, extraDirs),
          });
          // Notifications may complete a short turn before this reply is read.
          if (turn.status === "inProgress" && completedTurnId !== turn.id) {
            turnId = turn.id;
            if (interruptPending) await interruptTurn();
          }
        }
      }
    } finally {
      pumping = false;
    }
  }

  // Interrupts the current turn without closing its thread.
  async function interruptTurn() {
    if (!threadId || !turnId || closed) return;
    interruptPending = false;
    abortApprovals();
    try {
      await server.request("turn/interrupt", { threadId, turnId });
    } catch (err) {
      if (turnId && !closed) console.error("Could not interrupt Codex:", err);
    }
  }

  // Finishes the handshake before creating or resuming the thread.
  async function openThread() {
    await server.initialize();
    const response = await server.request<ThreadResponse>(opts.resumeId ? "thread/resume" : "thread/start", {
      ...(opts.resumeId ? { threadId: opts.resumeId } : {}),
      cwd: opts.cwd, model, approvalPolicy: accessPolicy(access).approvalPolicy,
      sandbox: access === "all" ? "danger-full-access" : "workspace-write",
      approvalsReviewer: accessPolicy(access).approvalsReviewer,
      // Extras like the Queen's. Codex keeps the tools with the thread, so
      // thread/resume doesn't take them again.
      ...(opts.resumeId ? {} : {
        developerInstructions: opts.extras?.instructions,
        dynamicTools: tools.map(toolSpec),
      }),
    });
    if (closed) return;
    threadId = response.thread.id;
    ready = true;
    opts.onEvent({ type: "started", sessionId: threadId, model: response.model });
    await pump();
  }
  void openThread().catch(fail);

  return {
    // Sends immediately once the thread exists, or steers its active turn.
    send(text, images = []) {
      if (closed) return;
      input.push({ text, images });
      void pump().catch(fail);
    },
    // Saves the selected model for the next turn/start request.
    setModel(nextModel) { model = nextModel; },
    // Saves the effort for the next turn/start request, which applies it from then on.
    setEffort(nextEffort) { effort = nextEffort; },
    // Saves the access for the next turn/start request.
    setAccess(nextAccess) { access = nextAccess; },
    // Also remembers an interrupt requested while turn/start is in flight.
    interrupt() {
      input.length = 0;
      interruptPending = turnId !== null || pumping;
      void interruptTurn();
    },
    // Kills this session's server and cancels outstanding prompts.
    close() {
      closed = true;
      abortApprovals();
      server.close();
    },
  };
}

// Hive's access choices as Codex approval and sandbox settings for turn/start.
// "ask" asks before anything but safe reads. "edits" lets Codex work inside
// the project and ask only when it needs more. "auto" is "edits", but Codex's
// own reviewer answers those asks, and only risky ones reach the user.
// "all" never asks and has no sandbox.
// `extraDirs` are folders Codex may write to besides the project, like the Queen's notes.
function accessPolicy(access: Access, extraDirs: string[] = []) {
  if (access === "all") {
    return { approvalPolicy: "never", approvalsReviewer: "user", sandboxPolicy: { type: "dangerFullAccess" } };
  }
  return {
    approvalPolicy: access === "ask" ? "untrusted" : "on-request",
    approvalsReviewer: access === "auto" ? "auto_review" : "user",
    sandboxPolicy: {
      type: "workspaceWrite",
      writableRoots: extraDirs,
      networkAccess: false,
      excludeTmpdirEnvVar: false,
      excludeSlashTmp: false,
    },
  };
}

// A Hive tool as a Codex dynamic tool, with its zod input as JSON Schema.
function toolSpec(tool: HiveTool) {
  return {
    type: "function",
    name: tool.name,
    description: tool.description,
    inputSchema: z.toJSONSchema(z.object(tool.input)),
  };
}

// Converts a percent into the bounded fraction Hive uses for plan limits.
function fraction(percent: number): number {
  return Math.max(0, Math.min(1, percent / 100));
}

// Subtracts the thread total at turn start, including all model calls in the turn.
function turnUsage(total: Tokens, baseline: Tokens): Usage {
  return {
    input: Math.max(0, total.inputTokens - baseline.inputTokens),
    output: Math.max(0, total.outputTokens - baseline.outputTokens),
    cacheRead: Math.max(0, total.cachedInputTokens - baseline.cachedInputTokens),
    cacheWrite: 0,
  };
}

// Item types Hive doesn't show: the user's own message, hidden reasoning,
// and bookkeeping items.
const HIDDEN_ITEMS = new Set([
  "userMessage",
  "reasoning",
  "plan",
  "hookPrompt",
  "enteredReviewMode",
  "exitedReviewMode",
  "contextCompaction",
  "subAgentActivity",
]);

// Turns one item notification into Hive events. A finished agent message
// becomes "text". Every other item is a tool: "item/started" gives its call,
// and "item/completed" gives its result.
function itemEvents(item: Item, completed: boolean): EngineEvent[] {
  if (item.type === "agentMessage") return completed ? [{ type: "text", text: item.text ?? "" }] : [];
  if (HIDDEN_ITEMS.has(item.type)) return [];

  const isCommand = item.type === "commandExecution";
  if (!completed) {
    // Dynamic tools are Hive's own, so they get the same name the Claude side uses.
    const name = isCommand
      ? "shell"
      : item.type === "fileChange"
        ? "apply_patch"
        : item.type === "dynamicToolCall"
          ? `mcp__hive__${item.tool}`
          : (item.tool ?? item.type);
    const input = isCommand ? { command: item.command, cwd: item.cwd } : (item.arguments ?? item.changes ?? item);
    return [{ type: "tool_call", id: item.id, name, input }];
  }

  const output = isCommand
    ? (item.aggregatedOutput ?? "")
    : item.type === "dynamicToolCall"
      ? toolText(item.contentItems)
      : (item.result ?? item.error ?? item.contentItems ?? item.changes ?? item);
  const failedExit = item.exitCode != null && item.exitCode !== 0;
  const isError =
    item.status === "failed" || item.status === "declined" || item.success === false || item.error != null || failedExit;
  return [{ type: "tool_result", id: item.id, output: typeof output === "string" ? output : JSON.stringify(output), isError }];
}

// The text parts of a dynamic tool's result, joined.
function toolText(contentItems: unknown): string {
  const parts = Array.isArray(contentItems) ? (contentItems as { text?: string }[]) : [];
  return parts.map((p) => p.text ?? "").join("\n");
}

// Owns newline-delimited JSON-RPC over one app-server process's stdio.
class AppServer {
  private process: Bun.Subprocess<"pipe", "pipe", "inherit">;
  private nextId = 0;
  private pending = new Map<RpcId, { resolve: (value: unknown) => void; reject: (err: Error) => void }>();
  private stopped = false;

  // Starts reading before callers send requests so fast replies are never missed.
  constructor(cwd?: string, private onMessage: (msg: RpcMessage) => void = () => {}, onExit: (code: number) => void = () => {}) {
    this.process = Bun.spawn([Bun.which("codex") ?? "codex", "app-server"], { cwd, stdin: "pipe", stdout: "pipe", stderr: "inherit" });
    this.readingDone = this.read().catch((err) => {
      this.rejectPending(err instanceof Error ? err : new Error(String(err)));
      this.close();
    });
    void this.process.exited.then(async (code) => {
      // Drain stdout before reporting exit so final events reach Hive first.
      await this.readingDone;
      this.stopped = true;
      this.rejectPending(new Error(`Codex app-server exited with code ${code}`));
      onExit(code);
    });
  }

  private readingDone: Promise<void>;

  // Sends the required initialize request followed by initialized notification.
  async initialize() {
    // experimentalApi turns on dynamic tools, which the Queen's tools use.
    await this.request("initialize", {
      clientInfo: { name: "hive", title: "Hive", version: "1.0.0" },
      capabilities: { experimentalApi: true },
    });
    this.write({ method: "initialized" });
  }

  // Matches a server reply to its request. The caller supplies the result type.
  async request<T>(method: string, params: unknown): Promise<T> {
    if (this.stopped) throw new Error("Codex app-server is closed");
    const id = ++this.nextId;
    const result = new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try { this.write({ id, method, params }); } catch (err) {
        this.pending.delete(id);
        reject(err);
      }
    });
    return await result as T;
  }

  // Writes one JSON message per line, as required by the stdio transport.
  write(msg: RpcMessage) {
    if (this.stopped) throw new Error("Codex app-server is closed");
    this.process.stdin.write(JSON.stringify(msg) + "\n");
    this.process.stdin.flush();
  }

  // Closes this server and rejects requests that can no longer finish.
  close() {
    if (this.stopped) return;
    this.stopped = true;
    this.rejectPending(new Error("Codex app-server is closed"));
    this.process.kill();
  }

  // Releases all waiting RPC callers on EOF, close, or a read error.
  private rejectPending(err: Error) {
    for (const request of this.pending.values()) request.reject(err);
    this.pending.clear();
  }

  // Keeps partial lines between chunks and separates responses from server messages.
  private async read() {
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const chunk of this.process.stdout) {
      buffer += decoder.decode(chunk, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!line.trim()) continue;
        let msg: RpcMessage;
        try {
          msg = JSON.parse(line) as RpcMessage;
        } catch {
          continue; // not a protocol message, skip it
        }
        if (msg.id !== undefined && !msg.method) {
          const request = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) request?.reject(new Error(msg.error.message));
          else request?.resolve(msg.result);
        } else this.onMessage(msg);
      }
    }
    this.rejectPending(new Error("Codex app-server closed stdout"));
  }
}
