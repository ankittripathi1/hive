import {
  createSdkMcpServer,
  deleteSession,
  forkSession,
  getSessionMessages,
  renameSession,
  query,
  tool,
  type CanUseTool,
  type EffortLevel,
  type Options,
  type PermissionMode,
  type PermissionResult,
  type PermissionUpdate,
  type SDKMessage,
  type SessionMessage,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { emptyUsage } from "../../shared/bee";
import type { Access, ImageRef, ModelInfo, Usage } from "../../shared/bee";
import { readImageBase64 } from "../attachments";
import { findPrompt } from "./prompts";
import { which } from "../shellPath";
import type {
  Engine,
  EngineEvent,
  Runtime,
  SessionExtras,
  StartOptions,
} from "./types";

// The user's own `claude`, so Hive runs the same version and login as their
// terminal. If it's missing, the SDK falls back to its bundled copy.
const CLAUDE_PATH = which("claude") ?? undefined;

// Hive's access choices as Claude Code permission modes.
const PERMISSION_MODES: Record<Access, PermissionMode> = {
  ask: "default",
  edits: "acceptEdits",
  auto: "auto", // a classifier approves or denies, and asks through canUseTool when unsure
  all: "bypassPermissions",
};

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
  start: startClaudeSession,
  async listCommands(cwd) {
    const q = query({
      prompt: new InputQueue(),
      options: {
        cwd,
        pathToClaudeCodeExecutable: CLAUDE_PATH,
        ...leanOptions(),
      },
    });
    try {
      return await q.supportedCommands();
    } finally {
      q.close();
    }
  },
  // Removes the session's file from ~/.claude/projects, so deleted sessions
  // don't show up in `claude --resume` either.
  deleteSession: (sessionId, cwd) => deleteSession(sessionId, { dir: cwd }),
  fetchLimits,
};

// Starts one Claude Code session. Messages pushed with send() go in as user
// turns. Everything Claude Code says comes back through opts.onEvent.
export function startClaudeSession(
  opts: StartOptions,
  sdkOptions: Partial<Options> = {},
): Runtime {
  const input = new InputQueue();
  const q = query({
    prompt: input,
    options: {
      cwd: opts.cwd,
      model: opts.model,
      effort: opts.effort as EffortLevel | undefined,
      resume: opts.resumeId,
      // Sends text as it is written, so the reply streams in.
      includePartialMessages: true,
      // Whatever needs an OK under this mode goes to canUseTool, which asks the user.
      permissionMode: PERMISSION_MODES[opts.access],
      // Lets the user switch to "approve everything" later in the session.
      allowDangerouslySkipPermissions: true,
      canUseTool: askUser(opts.askPermission),
      pathToClaudeCodeExecutable: CLAUDE_PATH,
      ...leanOptions(opts.autoCompactTokens),
      ...extraOptions(opts.extras),
      ...(opts.ephemeral ? { persistSession: false, tools: [] } : {}),
      ...sdkOptions,
    },
  });

  let sessionId = opts.resumeId;
  let manualCompaction = false;
  let localCommand = false;
  let terminalCommands = new Set<string>();
  let contextEpoch = 0;
  async function refreshContext() {
    const epoch = contextEpoch;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const info = await Promise.race([
        q.getContextUsage({ detail: "summary" }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Context unavailable")),
            8000,
          );
        }),
      ]);
      if (
        epoch === contextEpoch &&
        Number.isFinite(info.totalTokens) &&
        info.rawMaxTokens > 0
      ) {
        opts.onEvent({
          type: "context",
          context: {
            used: info.totalTokens,
            window: info.rawMaxTokens,
            estimated: true,
            measuredAt: Date.now(),
          },
        });
      }
    } catch {
      /* Older user-installed CLIs may not expose context usage. */
    } finally {
      clearTimeout(timeout);
    }
  }

  // total_cost_usd is a running total for this session. Hive wants each turn's cost.
  let lastTotalCost = 0;

  (async () => {
    try {
      for await (const msg of q) {
        if (msg.type === "system" && msg.subtype === "init") {
          sessionId = msg.session_id;
          terminalCommands = new Set(msg.terminal_slash_commands ?? []);
        }
        if (msg.type === "system" && msg.subtype === "local_command_output") {
          if (msg.content) opts.onEvent({ type: "text", text: msg.content });
          if (manualCompaction || localCommand) {
            manualCompaction = false;
            localCommand = false;
            opts.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
            void refreshContext();
          }
        }
        if (msg.type === "result") {
          manualCompaction = false;
          localCommand = false;
        }
        for (const e of toEvents(msg)) {
          if (e.type === "turn_done") {
            const total = e.costUsd;
            e.costUsd = total - lastTotalCost;
            lastTotalCost = total;
          }
          opts.onEvent(e);
          if (e.type === "turn_done") void refreshContext();
        }
      }
      opts.onEvent({ type: "exited", code: 0 });
    } catch (err) {
      console.error("Claude session stopped with an error:", err);
      opts.onEvent({ type: "exited", code: 1 });
    }
  })();

  // Images are read from disk before sending. The chain keeps messages in
  // the order the user sent them, even when one has bigger images to read.
  let sending = Promise.resolve();

  return {
    refreshContext,
    async fork() {
      if (!sessionId)
        throw new Error("Send a message before forking this session.");
      return (await forkSession(sessionId, { dir: opts.cwd })).sessionId;
    },
    async rename(title) {
      if (!sessionId)
        throw new Error("Send a message before renaming the native session.");
      await renameSession(sessionId, title, { dir: opts.cwd });
    },
    async listCommands() {
      return (await q.supportedCommands()).filter(
        (c) => !terminalCommands.has(c.name),
      );
    },
    async compact(instructions) {
      await sending;
      manualCompaction = true;
      input.push(instructions ? `/compact ${instructions}` : "/compact");
    },
    // Hive's message id doubles as Claude's message uuid, so it is the nativeId too.
    send(text, images = [], messageId) {
      if (text.trimStart().startsWith("/")) localCommand = true;
      if (messageId)
        opts.onEvent({ type: "message_sent", messageId, nativeId: messageId });
      sending = sending
        .then(async () =>
          input.push(await messageContent(text, images), messageId),
        )
        .catch((err) => console.error("Could not send to Claude:", err));
    },
    // Copies the session up to the entry before the message into a new
    // session. Before the first message there is nothing to keep.
    async rewind(target) {
      if (!sessionId)
        throw new Error("Send a message before rewinding this session.");
      const messages = await getSessionMessages(sessionId, { dir: opts.cwd });
      const at = target.nativeId
        ? messages.findIndex((m) => m.uuid === target.nativeId)
        : findPrompt(messages, promptText, target);
      if (at < 0)
        throw new Error(
          "Claude no longer has this message in its context, so Hive can't rewind to it.",
        );
      if (at === 0) return undefined;
      const fork = await forkSession(sessionId, {
        dir: opts.cwd,
        upToMessageId: messages[at - 1].uuid,
      });
      return fork.sessionId;
    },
    setModel(model) {
      contextEpoch++;
      q.setModel(model).catch((err) =>
        console.error("Could not switch model:", err),
      );
    },
    // Changes effort in the live session. null goes back to the model's default.
    setEffort(effort) {
      q.applyFlagSettings({
        effortLevel: (effort as EffortLevel | undefined) ?? null,
      }).catch((err) => console.error("Could not change effort:", err));
    },
    setAccess(access) {
      q.setPermissionMode(PERMISSION_MODES[access]).catch((err) =>
        console.error("Could not change permissions:", err),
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

// Claude Code reads and edits files through the shell more and more, like
// `sed -n` to read and python scripts to edit. Hive's "auto-accept edits"
// only covers the Edit and Write tools, so each shell edit asks the user.
const FILE_TOOLS_RULE =
  "Read files with the Read tool, not cat, head, tail or sed. Change files with the Edit or Write tool, " +
  "not python, sed, perl or shell redirects. The user can let Hive auto-accept Edit and Write, " +
  "while shell commands follow the session's selected permission mode.";

// Keeps the context small. The user's skills, slash commands and CLAUDE.md
// still load, but their hooks and MCP servers don't: hook output and MCP
// tool lists cost thousands of tokens in every session. That includes the
// claude.ai connectors (Gmail, Notion...), which load outside settings files.
// Hive's own tools come back through extraOptions(), which sets mcpServers.
function leanOptions(autoCompactTokens?: number): Partial<Options> {
  return {
    settings: {
      disableAllHooks: true,
      ...(autoCompactTokens ? { autoCompactWindow: autoCompactTokens } : {}),
    },
    strictMcpConfig: true,
    mcpServers: {},
    env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" } as Record<
      string,
      string
    >,
  };
}

// Turns Hive's session extras into SDK options. Every session gets Claude
// Code's own system prompt, plus FILE_TOOLS_RULE and any extra instructions.
// Hive's tools become an in-process MCP server named "hive", so Claude sees
// them as mcp__hive__<name>.
// askUser() lets them run without a prompt, since they are Hive's own code.
function extraOptions(extras: SessionExtras | undefined): Partial<Options> {
  const tools = extras?.tools ?? [];
  return {
    systemPrompt: {
      type: "preset",
      preset: "claude_code",
      append: [FILE_TOOLS_RULE, extras?.instructions]
        .filter(Boolean)
        .join("\n\n"),
    },
    additionalDirectories: extras?.extraDirs,
    mcpServers: tools.length
      ? {
          hive: createSdkMcpServer({
            name: "hive",
            tools: tools.map((t) =>
              tool(t.name, t.description, t.input, async (args) => {
                try {
                  return {
                    content: [{ type: "text", text: await t.run(args) }],
                  };
                } catch (err) {
                  return {
                    content: [
                      {
                        type: "text",
                        text: `Error: ${(err as Error).message}`,
                      },
                    ],
                    isError: true,
                  };
                }
              }),
            ),
          }),
        }
      : {},
  };
}

// Turns Claude Code's permission check into a question for the user, and
// the user's answer back into what Claude Code expects.
export function askUser(askPermission: StartOptions["askPermission"]): CanUseTool {
  return async (toolName, input, options): Promise<PermissionResult> => {
    // Hive's own tools (an in-process server this SDK host registered).
    if (options.mcpServer?.source === "sdk")
      return { behavior: "allow", updatedInput: input };

    // Claude's questions show as a question card. The picks go back in `answers`.
    if (toolName === "AskUserQuestion") {
      const answer = await askPermission(
        { id: options.toolUseID, toolName, title: "Claude has a question for you", input, canAlwaysAllow: false },
        options.signal,
      );
      if (typeof answer === "object")
        return { behavior: "allow", updatedInput: { ...input, answers: answer.answers }, decisionClassification: "user_temporary" };
      return { behavior: "deny", message: "The user dismissed the question without answering.", decisionClassification: "user_reject" };
    }

    const answer = await askPermission(
      {
        id: options.toolUseID,
        toolName,
        title:
          options.title ??
          `Claude wants to use ${options.displayName ?? toolName}`,
        // Bash calls carry their own short description, like "Run the tests".
        description:
          options.description ??
          (typeof input.description === "string"
            ? input.description
            : options.decisionReason),
        input,
        canAlwaysAllow:
          !options.suppressAlwaysAllowRule &&
          (options.suggestions?.length ?? 0) > 0,
      },
      options.signal,
    );

    if (answer === "deny") {
      return {
        behavior: "deny",
        message: "The user denied this.",
        decisionClassification: "user_reject",
      };
    }
    if (answer === "always") {
      return {
        behavior: "allow",
        updatedInput: input,
        updatedPermissions: sessionOnly(options.suggestions ?? []),
        decisionClassification: "user_permanent",
      };
    }
    return {
      behavior: "allow",
      updatedInput: input,
      decisionClassification: "user_temporary",
    };
  };
}

// Claude Code may suggest saving an "always allow" rule to a settings file,
// even inside the project. Hive keeps such rules for the current session only,
// so it never changes files in the user's repo or home folder.
function sessionOnly(suggestions: PermissionUpdate[]): PermissionUpdate[] {
  return suggestions.map((s) => ({ ...s, destination: "session" }));
}

// Reads the plan's usage the way Claude Code's /usage does. Hive's own
// sessions only report usage after a turn, so this is the way to see use
// from everywhere else (the desktop app, the terminal). It opens a session,
// asks, and closes it before any message is sent. The SDK marks this call as
// experimental, so any failure just means "unknown".
async function fetchLimits() {
  const q = query({
    prompt: new InputQueue(),
    options: { pathToClaudeCodeExecutable: CLAUDE_PATH },
  });
  try {
    const usage =
      await q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
        skipBehaviors: true,
      });
    const five = usage.rate_limits?.five_hour;
    const seven = usage.rate_limits?.seven_day;
    if (five?.utilization == null && seven?.utilization == null) return null;
    return {
      fiveHour: (five?.utilization ?? 0) / 100,
      sevenDay: (seven?.utilization ?? 0) / 100,
      fiveHourResetsAt: five?.resets_at
        ? Date.parse(five.resets_at)
        : undefined,
      sevenDayResetsAt: seven?.resets_at
        ? Date.parse(seven.resets_at)
        : undefined,
    };
  } catch {
    return null;
  } finally {
    q.close();
  }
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
          efforts: m.supportsEffort ? m.supportedEffortLevels : undefined,
        }))
    );
  } finally {
    q.close();
  }
}

// Turns one SDK message into zero or more Hive events. Messages Hive doesn't
// show yet (hooks, status, thinking) turn into nothing.
function toEvents(msg: SDKMessage): EngineEvent[] {
  switch (msg.type) {
    case "stream_event": {
      // Only the main reply streams; subagents report through their tool result.
      const e = msg.event;
      if (
        msg.parent_tool_use_id ||
        e.type !== "content_block_delta" ||
        e.delta.type !== "text_delta"
      )
        return [];
      return [{ type: "text_delta", text: e.delta.text }];
    }

    case "system":
      if (msg.subtype === "compact_boundary")
        return [{ type: "compaction", phase: "completed" }];
      if (msg.subtype === "status" && msg.status === "compacting")
        return [{ type: "compaction", phase: "started" }];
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

// The text of a prompt the user sent, or undefined for other entries, like
// tool results, which Claude also saves as user messages.
function promptText(m: SessionMessage): string | undefined {
  if (m.type !== "user") return undefined;
  const content = (m.message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content) || content.some((b) => b?.type === "tool_result"))
    return undefined;
  return content
    .flatMap((b) => (b?.type === "text" ? [b.text as string] : []))
    .join("\n");
}

// A user message for Claude: the images as base64 blocks, then the text.
// Plain text when there are no images.
async function messageContent(
  text: string,
  images: ImageRef[],
): Promise<SDKUserMessage["message"]["content"]> {
  if (images.length === 0) return text;
  const blocks = await Promise.all(
    images.map(async (img) => ({
      type: "image" as const,
      source: {
        type: "base64" as const,
        media_type: img.mediaType as
          | "image/png"
          | "image/jpeg"
          | "image/gif"
          | "image/webp",
        data: await readImageBase64(img.path),
      },
    })),
  );
  return text.trim() ? [...blocks, { type: "text" as const, text }] : blocks;
}

// The SDK reads user turns from an async iterable. This one lets Hive push a
// message whenever the user sends one, and waits while it's empty.
class InputQueue implements AsyncIterable<SDKUserMessage> {
  private items: SDKUserMessage[] = [];
  private wake: (() => void) | null = null;

  push(content: SDKUserMessage["message"]["content"], uuid?: string) {
    this.items.push({
      type: "user",
      ...(uuid ? { uuid: uuid as SDKUserMessage["uuid"] } : {}),
      message: { role: "user", content },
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
