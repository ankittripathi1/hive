// The agent CLIs Hive can run. A string union stays readable in JSON and SQLite.
export type ProviderId = "claude" | "codex" | "ollama" | "opencode";

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  claude: "Claude Code",
  codex: "Codex",
  ollama: "Ollama",
  opencode: "OpenCode",
};

export type SlashCommand = {
  name: string;
  description: string;
  argumentHint?: string;
  aliases?: string[];
  kind?: "skill"; // a provider skill, not a built-in command
};

export type ContextUsage = {
  used: number;
  window: number;
  estimated?: boolean; // Claude’s summary includes local estimates
  measuredAt: number;
  categories?: { name: string; tokens: number; kind: "used" | "free" | "buffer" | "deferred" }[];
  // These expand the category totals; they are not additional context usage.
  details?: { name: string; items: { name: string; tokens: number }[] }[];
  // Latest request usage, separate from context categories. Cache and reasoning are included in input/output.
  latestUsage?: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
    cacheWriteInputTokens?: number;
    reasoningOutputTokens?: number;
  };
};

export type Usage = {
  input: number; // uncached input; cache reads/writes are separate categories
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export const emptyUsage: Usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
};

// A Claude Code session found on disk for a project, like one the user ran
// with `claude` in a terminal. Hive can open it as a bee and continue it.
export type TerminalSession = {
  sessionId: string;
  title: string;
  updatedAt: number; // ms since epoch
};

// A project folder in the sidebar. `git` is true when it's a git repo with
// commits, so a bee can get its own worktree there.
export type Project = { name: string; path: string; git: boolean };

// `efforts` lists the reasoning effort levels the model takes, like "low" or
// "high". Empty or missing when the model has no effort setting.
// `defaultEffort` is what it uses when none is picked, when the provider says.
export type ModelInfo = {
  id: string;
  name: string;
  description?: string;
  efforts?: string[];
  defaultEffort?: string;
};

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  models: ModelInfo[];
  error?: string;
};

// Wall time for one response segment, including tool calls and permission waits.
// Optional so imported and older transcripts remain readable without invented times.
export type TurnActivity = { startedAt: number; finishedAt?: number; model: string; provider: ProviderId };

export type Block =
  // `id` is Hive's own. `nativeId` is the provider's id for the message (Claude's
  // message uuid, Codex's turn id), set once the provider has it. Rewind needs it.
  | { kind: "user"; text: string; images?: ImageRef[]; id?: string; nativeId?: string; activity?: TurnActivity }
  | { kind: "text"; text: string }
  | {
      kind: "tool";
      id: string;
      name: string;
      input: unknown;
      output?: string;
      isError?: boolean;
    }
  | { kind: "note"; text: string; provider?: ProviderId; model?: string } // Hive notes, like "Switched to opus" or "Switched from Claude Code to Codex"
  | { kind: "report"; text: string; activity?: TurnActivity }; // Hive telling the Queen about one of its bees

// An image attached to a user message. The file lives in ~/.hive/attachments.
export type ImageRef = { path: string; mediaType: string; name: string };

// A file the UI sends with a message, before Hive saves it. `data` is the
// file as base64, without a "data:" prefix. PNG, JPEG, GIF and WebP go to the
// engine as images. Any other file, like a PDF, goes in as a path in the text.
export type ImageUpload = { name: string; mediaType: string; data: string };

// How much a bee may do without asking the user.
// "ask": ask before edits and commands. "edits": file edits in the project go
// through, commands still ask. "auto": a reviewer model approves safe calls
// and asks the user only about risky ones. "all": nothing asks.
export const ACCESS_LEVELS = ["ask", "edits", "auto", "all"] as const;
export type Access = (typeof ACCESS_LEVELS)[number];

export function isAccess(value: string): value is Access {
  return (ACCESS_LEVELS as readonly string[]).includes(value);
}

export const ACCESS_LABELS: Record<Access, string> = {
  ask: "Ask me",
  edits: "Auto-accept edits",
  auto: "Auto",
  all: "Approve everything",
};

// A bee is a record Hive owns. The live session behind it can end and be resumed.
export type Bee = {
  id: string;
  role: "queen" | "worker"; // there is one Queen; every other session is a worker
  startedBy: "user" | "queen"; // the Queen gets reports about the bees it started
  title: string;
  autoTitle?: boolean; // provisional title awaiting a summary; false for manual/generated titles
  cwd: string;
  provider: ProviderId;
  model: string;
  effort?: string; // reasoning effort, like "high"; unset uses Hive's Medium default
  access: Access;
  providerSessionId?: string; // the CLI's own session id, used for --resume
  blocks: Block[];
  todos?: import("./conversationTodos").ConversationTodo[]; // discussion topics, independent of implementation tasks
  contextStart?: number; // messages before the latest context reset stay out of handoffs
  transcriptStart?: number; // /clear hides earlier blocks without deleting saved history
  busy: boolean; // a turn is running
  context?: ContextUsage; // active provider’s latest context, not lifetime tokens
  compacting?: boolean;
  usage: Usage; // whole session
  costUsd: number; // whole session
  permissionRequests: PermissionRequest[]; // tool calls waiting for the user's answer
  worktree?: Worktree; // set when the bee works on its own branch instead of in cwd
  handoffBrief?: string; // after a provider switch: a summary sent with the next message
  archived: boolean; // put away by hand; hidden from the sidebar unless asked for
  pinned?: boolean; // stays at the top of its list and never settles by itself
  // When the session settled: done for now, so it moves to the folded
  // "Settled" group. It settles by hand, after a merge, or after being idle.
  // The next message brings it back.
  settledAt?: number;
  keepActive?: boolean; // unsettled by hand, so it doesn't settle by itself again until the next message
  lastTurn?: { outcome: "done" | "failed"; at: number }; // how the latest turn ended; unset while none has
  seenAt?: number; // when the user last viewed the bee after a turn ended; lastTurn after it is unseen
  createdAt: number; // ms since epoch
  updatedAt: number; // ms since epoch, changes on every update
};

// A bee's own git worktree. The session runs in `path`, on `branch`, which
// started from `base` in the project. Merging brings `branch` into `base`.
export type Worktree = { path: string; branch: string; base: string };

// A tool call the bee wants to make and the user must allow or deny.
export type PermissionRequest = {
  id: string; // the tool call's id
  toolName: string;
  title: string; // a full sentence, like "Claude wants to run bun test"
  description?: string;
  input: unknown; // the tool's input, like { command: "bun test" }
  canAlwaysAllow: boolean; // false when "always allow" would grant more than this one call
};

// "always" allows this kind of call for the rest of the session.
// The object form answers Claude's AskUserQuestion, keyed by question text.
export type PermissionAnswer = "allow" | "always" | "deny" | { answers: Record<string, string> };

// How much of the subscription's usage windows is used, from 0 to 1, and
// when each window resets (ms since epoch, when known). It belongs to the
// account, not to one bee, so Hive keeps one per provider.
export type PlanLimits = {
  provider: ProviderId;
  fiveHour: number;
  sevenDay: number;
  fiveHourResetsAt?: number;
  sevenDayResetsAt?: number;
};
