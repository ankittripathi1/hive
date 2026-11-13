import { pathToFileURL } from "node:url";
import {
  createOpencodeClient,
  type AssistantMessage,
  type Event,
  type OpencodeClient,
  type Part,
  type PermissionRuleset,
} from "@opencode-ai/sdk/v2";
import type { Access, ModelInfo, Usage } from "../../shared/bee";
import { findPrompt } from "./prompts";
import type { Engine, EngineEvent, Runtime, StartOptions } from "./types";
import { which } from "../shellPath";

type Server = { url: string; password: string; process: Bun.Subprocess };
type ModelLimits = { window?: number; efforts: string[] };

let serverPromise: Promise<Server> | null = null;
let modelsCache: Promise<ModelInfo[]> | null = null;
const limits = new Map<string, ModelLimits>(); // filled by listModels, keyed by "provider/model"

// OpenCode as a Hive engine. Hive runs one `opencode serve` for all bees and
// talks to it with the OpenCode SDK. It uses the user's OpenCode login, so
// every provider they connected there (Zen, Go, and others) shows up.
export const opencodeEngine: Engine = {
  id: "opencode",
  name: "OpenCode",
  // Shares the model list across callers and clears it after a failure.
  listModels() {
    modelsCache ??= fetchModels().catch((err) => {
      modelsCache = null;
      throw err;
    });
    return modelsCache;
  },
  start,
  async deleteSession(sessionId, cwd) {
    await (await client(cwd)).session.delete({ sessionID: sessionId });
  },
};

// Starts the shared server on a free port with a random password, and waits
// until it says it is listening. A failed start is retried on the next call.
function server(): Promise<Server> {
  serverPromise ??= launch().catch((err) => {
    serverPromise = null;
    throw err;
  });
  return serverPromise;
}

async function launch(): Promise<Server> {
  const bin = findOpencode();
  const probe = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
  const port = probe.port;
  void probe.stop(true);
  const password = crypto.randomUUID();
  const proc = Bun.spawn([bin, "serve", "--hostname=127.0.0.1", `--port=${port}`], {
    env: { ...process.env, OPENCODE_SERVER_PASSWORD: password },
    stdout: "pipe",
    stderr: "pipe",
  });
  process.on("exit", () => proc.kill());
  void proc.exited.then(() => {
    serverPromise = null;
  });
  const url = await Promise.race([
    listening(proc.stdout),
    proc.exited.then(async (code) => {
      throw new Error(`opencode serve exited with code ${code}: ${(await new Response(proc.stderr).text()).trim()}`);
    }),
    Bun.sleep(20_000).then(() => {
      proc.kill();
      throw new Error("opencode serve did not start within 20 seconds.");
    }),
  ]);
  return { url, password, process: proc };
}

// Hive talks to the server API of OpenCode 1.x. OpenCode 2 serves a new API
// that the SDK can't read, so 2.x installs are skipped. Returns the first 1.x
// `opencode` on the PATH, or throws an error that says what to install.
function findOpencode(): string {
  const dirs = [...new Set((process.env.PATH ?? "").split(":").filter(Boolean))];
  const bins = [...new Set(dirs.map((dir) => which("opencode", dir)).filter((bin): bin is string => bin !== null))];
  const found = bins.map((path) => ({ path, version: opencodeVersion(path) }));
  const bin = pickOpencode(found);
  if (bin) return bin;
  const newer = found.find((f) => f.version);
  if (newer) throw new Error(`Hive needs OpenCode 1.x, but found only OpenCode ${newer.version} at ${newer.path}. Install 1.x with brew install sst/tap/opencode.`);
  throw new Error("OpenCode is not installed. Install it with brew install sst/tap/opencode, then run opencode auth login.");
}

// The version an `opencode` binary prints, like "1.18.31", or undefined if it doesn't run.
function opencodeVersion(bin: string): string | undefined {
  try {
    const out = Bun.spawnSync([bin, "--version"], { env: process.env, stdin: "ignore", stderr: "ignore", timeout: 5000 });
    return out.stdout.toString().match(/\d+\.\d+\.\d+/)?.[0];
  } catch {
    return undefined;
  }
}

// The first install with a 1.x version, in PATH order.
export function pickOpencode(found: { path: string; version?: string }[]): string | undefined {
  return found.find((f) => f.version?.startsWith("1."))?.path;
}

// Reads stdout until the "listening on http://..." line, then keeps draining
// it so the pipe never fills up.
async function listening(stdout: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stdout.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (; ;) {
    const { value, done } = await reader.read();
    if (done) throw new Error("opencode serve closed its output before it started.");
    text += decoder.decode(value, { stream: true });
    const url = text.match(/listening on (http:\/\/\S+)/)?.[1];
    if (url) {
      void (async () => {
        while (!(await reader.read()).done);
      })().catch(() => { });
      return url;
    }
  }
}

// A client for one project folder. OpenCode keeps one instance per folder.
async function client(directory: string): Promise<OpencodeClient> {
  const { url, password } = await server();
  return createOpencodeClient({
    baseUrl: url,
    directory,
    headers: { Authorization: `Basic ${btoa(`opencode:${password}`)}` },
  });
}

// Models from the providers the user is logged in to, as "provider/model".
async function fetchModels(): Promise<ModelInfo[]> {
  const { data, error } = await (await client(process.cwd())).provider.list();
  if (!data) throw new Error(`Could not list OpenCode models: ${JSON.stringify(error)}`);
  const models: ModelInfo[] = [];
  for (const provider of data.all.filter((p) => data.connected.includes(p.id))) {
    for (const m of Object.values(provider.models)) {
      if (m.status === "deprecated" || !m.capabilities.toolcall) continue;
      const id = `${provider.id}/${m.id}`;
      const efforts = Object.keys(m.variants ?? {});
      limits.set(id, { window: m.limit.context || undefined, efforts });
      const free = m.cost.input === 0 && m.cost.output === 0;
      models.push({
        id,
        name: m.name,
        description: [
          provider.name,
          m.limit.context ? `${Math.round(m.limit.context / 1000)}K context` : undefined,
          free ? "free" : `$${m.cost.input}/$${m.cost.output} per 1M tokens`,
        ].filter(Boolean).join(" · "),
        ...(efforts.length ? { efforts } : {}),
      });
    }
  }
  return models;
}

// "provider/model" as the SDK's model object. Model ids may contain slashes.
export function modelRef(id: string) {
  const at = id.indexOf("/");
  return { providerID: id.slice(0, at), modelID: id.slice(at + 1) };
}

// Hive's access choices as OpenCode permission rules. Later rules win.
// "ask" asks before anything but reads and searches. "edits" also lets file
// edits through. OpenCode has no reviewer of its own, so "auto" is "edits".
// "all" never asks. Reading .env files always asks, except in "all".
export function permissionRules(access: Access): PermissionRuleset {
  if (access === "all")
    return [
      { permission: "*", pattern: "*", action: "allow" },
      { permission: "question", pattern: "*", action: "deny" },
    ];
  const allow = ["read", "glob", "grep", "list", "lsp", "skill", "todowrite", "todoread", "task"];
  return [
    { permission: "*", pattern: "*", action: "ask" },
    ...allow.map((permission) => ({ permission, pattern: "*", action: "allow" as const })),
    { permission: "read", pattern: "*.env", action: "ask" },
    { permission: "read", pattern: "*.env.*", action: "ask" },
    { permission: "read", pattern: "*.env.example", action: "allow" },
    { permission: "edit", pattern: "*", action: access === "ask" ? "ask" : "allow" },
    // Hive has no UI for the model's own questions. Without this, a turn would wait forever.
    { permission: "question", pattern: "*", action: "deny" },
  ];
}

// OpenCode's tool names and input keys as the ones Hive's transcript knows.
const TOOL_NAMES: Record<string, string> = {
  bash: "Bash", read: "Read", write: "Write", edit: "Edit", multiedit: "MultiEdit",
  glob: "Glob", grep: "Grep", list: "LS", webfetch: "WebFetch", websearch: "WebSearch",
  todowrite: "TodoWrite", todoread: "TodoRead", task: "Task",
};
const INPUT_KEYS: Record<string, string> = { filePath: "file_path", oldString: "old_string", newString: "new_string" };

export function toolCall(tool: string, input: Record<string, unknown>) {
  return {
    name: TOOL_NAMES[tool] ?? tool,
    input: Object.fromEntries(Object.entries(input).map(([k, v]) => [INPUT_KEYS[k] ?? k, v])),
  };
}

// Turns one part update into Hive events. `seen` remembers which tool calls
// and texts were already reported, since OpenCode sends a part many times.
export function partEvents(part: Part, seen: Set<string>): EngineEvent[] {
  if (part.type === "text") {
    if (!part.time?.end || part.synthetic || seen.has(part.id) || !part.text.trim()) return [];
    seen.add(part.id);
    return [{ type: "text", text: part.text }];
  }
  if (part.type !== "tool" || part.state.status === "pending") return [];
  const events: EngineEvent[] = [];
  if (!seen.has(part.callID)) {
    seen.add(part.callID);
    events.push({ type: "tool_call", id: part.callID, ...toolCall(part.tool, part.state.input) });
  }
  if (part.state.status === "completed")
    events.push({ type: "tool_result", id: part.callID, output: part.state.output, isError: false });
  else if (part.state.status === "error")
    events.push({ type: "tool_result", id: part.callID, output: part.state.error, isError: true });
  return events;
}

function errorText(error: AssistantMessage["error"]): string {
  if (!error) return "unknown error";
  const message = "message" in error.data ? error.data.message : undefined;
  return typeof message === "string" && message ? message : error.name;
}

function start(opts: StartOptions): Runtime {
  let model = opts.model;
  let effort = opts.effort;
  let access = opts.access;
  let closed = false;
  let busy = false;
  let lastUsed = 0; // the last context size reported, since OpenCode repeats message updates
  const stop = new AbortController(); // ends the event stream
  const approvals = new Map<string, AbortController>();
  const seen = new Set<string>();
  const sentUserIds = new Set<string>();
  const pendingMessageIds: (string | undefined)[] = [];
  const children = new Set<string>(); // subagent sessions, whose permission asks come to us too
  // Final tokens and cost of each assistant message in the running turn.
  const turnMessages = new Map<string, { usage: Usage; cost: number }>();

  const opening = (async () => {
    const api = await client(opts.cwd);
    await opencodeEngine.listModels().catch(() => []); // fills `limits` for effort and context

    let sessionId = opts.resumeId;
    if (!sessionId) {
      const { data, error } = await api.session.create({ title: "Hive", permission: permissionRules(access) });
      if (!data) throw new Error(`Could not start an OpenCode session: ${JSON.stringify(error)}`);
      sessionId = data.id;
    } else {
      await api.session.update({ sessionID: sessionId, permission: permissionRules(access) });
    }
    const events = await api.event.subscribe({}, { signal: stop.signal });
    void listen(api, sessionId, events.stream).catch(fail);
    opts.onEvent({ type: "started", sessionId, model });
    return { api, sessionId };
  })();
  opening.catch(fail);

  function abortApprovals() {
    for (const controller of approvals.values()) controller.abort();
    approvals.clear();
  }

  function fail(err: unknown) {
    if (closed) return;
    closed = true;
    abortApprovals();
    stop.abort();
    opts.onEvent({ type: "text", text: `OpenCode: ${err instanceof Error ? err.message : String(err)}` });
    opts.onEvent({ type: "exited", code: 1 });
  }

  // Reads the server's event stream and keeps the events for this session.
  async function listen(api: OpencodeClient, sessionId: string, stream: AsyncIterable<Event>) {
    for await (const event of stream) {
      if (closed) return;
      onEvent(api, sessionId, event);
    }
    if (!closed) fail(new Error("The OpenCode server closed the connection."));
  }

  function onEvent(api: OpencodeClient, sessionId: string, event: Event) {
    switch (event.type) {
      case "session.created":
      case "session.updated":
        if (event.properties.info.parentID === sessionId) children.add(event.properties.info.id);
        return;
      case "permission.asked":
        if (event.properties.sessionID === sessionId || children.has(event.properties.sessionID))
          void approve(api, event.properties);
        return;
      case "permission.replied":
        approvals.get(event.properties.requestID)?.abort();
        approvals.delete(event.properties.requestID);
        return;
    }
    if (!("sessionID" in event.properties) || event.properties.sessionID !== sessionId) return;
    switch (event.type) {
      case "message.part.updated":
        for (const e of partEvents(event.properties.part, seen)) opts.onEvent(e);
        break;
      case "message.updated": {
        const info = event.properties.info;
        if (info.role === "user") {
          if (sentUserIds.has(info.id)) break;
          sentUserIds.add(info.id);
          const messageId = pendingMessageIds.shift();
          if (messageId) opts.onEvent({ type: "message_sent", messageId, nativeId: info.id });
          break;
        }
        const { tokens } = info;
        turnMessages.set(info.id, {
          usage: { input: tokens.input, output: tokens.output + tokens.reasoning, cacheRead: tokens.cache.read, cacheWrite: tokens.cache.write },
          cost: info.cost,
        });
        const window = limits.get(`${info.providerID}/${info.modelID}`)?.window;
        const used = tokens.total ?? tokens.input + tokens.output + tokens.reasoning + tokens.cache.read + tokens.cache.write;
        if (info.time.completed && window && used > 0 && used !== lastUsed) {
          lastUsed = used;
          opts.onEvent({ type: "context", context: { used, window, measuredAt: Date.now() } });
        }
        if (info.error && info.error.name !== "MessageAbortedError")
          opts.onEvent({ type: "text", text: `OpenCode error: ${errorText(info.error)}` });
        break;
      }
      case "session.compacted":
        opts.onEvent({ type: "compaction", phase: "completed" });
        break;
      case "session.idle": {
        if (!busy) break;
        busy = false;
        abortApprovals();
        const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
        let cost = 0;
        for (const m of turnMessages.values()) {
          usage.input += m.usage.input;
          usage.output += m.usage.output;
          usage.cacheRead += m.usage.cacheRead;
          usage.cacheWrite += m.usage.cacheWrite;
          cost += m.cost;
        }
        turnMessages.clear();
        opts.onEvent({ type: "turn_done", usage, costUsd: cost });
        break;
      }
    }
  }

  // Asks Hive about one tool use and sends back OpenCode's reply name.
  async function approve(api: OpencodeClient, request: Extract<Event, { type: "permission.asked" }>["properties"]) {
    const controller = new AbortController();
    approvals.set(request.id, controller);
    const command = typeof request.metadata.command === "string" ? request.metadata.command : undefined;
    const shown = toolCall(request.permission, request.metadata);
    try {
      const answer = await opts.askPermission(
        {
          id: request.tool?.callID ?? request.id,
          toolName: shown.name,
          title: command ? "OpenCode wants to run a command"
            : request.permission === "edit" ? "OpenCode wants to change files"
              : `OpenCode wants to use ${request.permission}`,
          description: command ?? (request.patterns.join(", ") || undefined),
          input: command ? { command } : shown.input,
          canAlwaysAllow: request.always.length > 0,
        },
        controller.signal,
      );
      if (!controller.signal.aborted && !closed)
        await api.permission.reply({ requestID: request.id, reply: answer === "always" ? "always" : answer === "allow" ? "once" : "reject" });
    } catch (err) {
      if (!controller.signal.aborted && !closed) {
        console.error("Could not ask for OpenCode approval:", err);
        await api.permission.reply({ requestID: request.id, reply: "reject" });
      }
    } finally {
      approvals.delete(request.id);
    }
  }

  async function active() {
    const session = await opening;
    if (closed) throw new Error("The OpenCode session is closed.");
    return session;
  }

  async function idle() {
    const session = await active();
    if (busy) throw new Error("Wait for the current turn to finish.");
    return session;
  }

  return {
    // Sends one message. OpenCode queues it if a turn is already running.
    send(text, images = [], messageId) {
      if (closed) return;
      pendingMessageIds.push(messageId);
      busy = true;
      void active().then(async ({ api, sessionId }) => {
        const variant = effort && limits.get(model)?.efforts.includes(effort) ? effort : undefined;
        const { error } = await api.session.promptAsync({
          sessionID: sessionId,
          model: modelRef(model),
          ...(variant ? { variant } : {}),
          ...(opts.extras?.instructions ? { system: opts.extras.instructions } : {}),
          parts: [
            ...images.map((image) => ({ type: "file" as const, mime: image.mediaType, filename: image.name, url: pathToFileURL(image.path).href })),
            { type: "text" as const, text },
          ],
        });
        if (error) throw new Error(`Could not send the message: ${JSON.stringify(error)}`);
      }).catch(fail);
    },
    async compact(instructions) {
      if (instructions?.trim())
        throw new Error("Opencode compaction does not support custom instruction. use /compact without arguments.")
      const { api, sessionId } = await idle();
      busy = true;
      opts.onEvent({ type: "compaction", phase: "started" });
      await api.session.summarize({ sessionID: sessionId, ...modelRef(model) });
    },
    refreshContext: async () => { },
    async rename(title) {
      const { api, sessionId } = await active();
      await api.session.update({ sessionID: sessionId, title });
    },
    async fork() {
      const { api, sessionId } = await idle();
      const { data } = await api.session.fork({ sessionID: sessionId });
      if (!data) throw new Error("OpenCode could not fork this session.");
      return data.id;
    },
    // Forks the session just before the message, so files on disk stay as they are.
    async rewind(target) {
      const { api, sessionId } = await idle();
      let messageID = target.nativeId;
      if (!messageID) {
        const { data = [] } = await api.session.messages({ sessionID: sessionId });
        const prompts = data.filter((m) => m.info.role === "user");
        const textOf = (m: (typeof prompts)[number]) =>
          m.parts.flatMap((p) => (p.type === "text" && !p.synthetic ? [p.text] : [])).join("\n");
        messageID = prompts[findPrompt(prompts, textOf, target)]?.info.id;
        if (!messageID) throw new Error("OpenCode no longer has this message in its history, so Hive can't rewind to it.");
      }
      const { data } = await api.session.fork({ sessionID: sessionId, messageID });
      if (!data) throw new Error("OpenCode could not rewind this session.");
      return data.id;
    },
    setModel(next) {
      model = next;
    },
    setEffort(next) {
      effort = next;
    },
    setAccess(next) {
      access = next;
      void active().then(({ api, sessionId }) => api.session.update({ sessionID: sessionId, permission: permissionRules(next) })).catch(fail);
    },
    interrupt() {
      pendingMessageIds.length = 0;
      void active().then(({ api, sessionId }) => api.session.abort({ sessionID: sessionId })).catch(fail);
    },
    close() {
      if (closed) return;
      closed = true;
      abortApprovals();
      stop.abort();
      if (opts.ephemeral)
        void opening.then(({ api, sessionId }) => api.session.delete({ sessionID: sessionId })).catch(() => { });
    },
  };
}
