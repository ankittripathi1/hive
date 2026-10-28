import type { z } from "zod";
import type {
  Access,
  ContextUsage,
  ImageRef,
  ModelInfo,
  PermissionAnswer,
  PermissionRequest,
  PlanLimits,
  ProviderId,
  Usage,
  SlashCommand,
} from "../../shared/bee";

// What a running CLI tells Hive. BeeManager turns these into Bee updates.
export type EngineEvent =
  | { type: "started"; sessionId: string; model: string }
  | { type: "message_sent"; messageId: string; nativeId: string } // the provider's id for a user message
  | { type: "text"; text: string }
  | { type: "text_delta"; text: string } // more of the text being written; a "text" event with all of it follows
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; output: string; isError: boolean }
  | { type: "turn_done"; usage: Usage; costUsd: number } // this turn only
  | { type: "context"; context?: ContextUsage }
  | { type: "compaction"; phase: "started" | "completed" }
  | { type: "limits"; fiveHour: number; sevenDay: number }
  | { type: "exited"; code: number };

export type StartOptions = {
  ephemeral?: boolean; // background reflection: do not retain a native conversation
  cwd: string;
  model: string;
  effort?: string; // unset: the model's default
  access: Access;
  resumeId?: string;
  autoCompactTokens?: number; // compact the context at this size; unset: the provider's default
  onEvent: (e: EngineEvent) => void;
  // Called when the bee wants to use a tool that needs the user's OK.
  // The bee waits until the promise resolves. The signal fires if the
  // request is cancelled, for example when the turn is interrupted.
  askPermission: (request: PermissionRequest, signal: AbortSignal) => Promise<PermissionAnswer>;
  // Extra setup for special sessions, like the Queen. Engines that can't
  // support a part simply skip it.
  extras?: SessionExtras;
};

export type SessionExtras = {
  instructions?: string; // added to the end of the agent's system prompt
  tools?: HiveTool[]; // Hive's own tools, which run inside Hive's process
  extraDirs?: string[]; // folders the agent may also work in, besides cwd
};

// A tool Hive gives to an agent. `input` describes the arguments with zod,
// and `run` returns the text the agent sees as the tool's result.
// Build one with hiveTool() so `run` gets typed arguments.
export type HiveTool = {
  name: string;
  description: string;
  input: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<string>;
};

// Wraps a tool so `run` gets arguments typed from its zod shape.
export function hiveTool<S extends z.ZodRawShape>(
  name: string,
  description: string,
  input: S,
  run: (args: z.infer<z.ZodObject<S>>) => Promise<string>,
): HiveTool {
  return { name, description, input, run: (args) => run(args as z.infer<z.ZodObject<S>>) };
}

// One live session for a bee. It can end or crash; the bee record stays,
// and BeeManager starts a new runtime with resumeId on the next message.
export interface Runtime {
  rename?(title: string): Promise<void>;
  goal?(args: string): Promise<string>;
  review?(target: ReviewTarget): Promise<void>;
  fork?(): Promise<string>; // native thread id, preserving provider context
  compact(instructions?: string): Promise<void>; // native events confirm completion
  listCommands?(): Promise<SlashCommand[]>; // commands available in this native session
  refreshContext(): Promise<void>;
  // Cuts the native conversation back to just before a user message. Returns
  // the session id to resume from, or undefined to start fresh.
  rewind?(target: RewindTarget): Promise<string | undefined>;
  // Images are saved files, sent before the text. With a messageId, the
  // runtime reports the message's nativeId through a "message_sent" event.
  send(text: string, images?: ImageRef[], messageId?: string): void;
  setModel(model: string): void; // applies from the next turn
  setEffort(effort: string | undefined): void; // applies from the next turn; undefined: the model's default
  setAccess(access: Access): void; // Claude applies it right away, Codex from the next turn
  interrupt(): void; // stop the turn, keep the session
  close(): void; // kill the process
}

// The user message to rewind to. Without a nativeId (messages saved before
// Hive kept them) the engine finds it by text: the (later + 1)th message with
// this text, counting from the end.
export type RewindTarget = { nativeId?: string; text: string; later: number };

// One provider, like Claude Code or Codex.
export interface Engine {
  id: ProviderId;
  name: string;
  listModels(): Promise<ModelInfo[]>;
  listCommands?(cwd: string): Promise<SlashCommand[]>; // discovery before the first message
  start(opts: StartOptions): Runtime;
  // Deletes the provider's own saved copy of a session, when it keeps one.
  // `cwd` is the folder the session ran in.
  deleteSession?(sessionId: string, cwd: string): Promise<void>;
  // Reads the plan's current usage from the provider, including use from
  // other apps on the same account. Null when the provider can't tell.
  fetchLimits?(): Promise<Omit<PlanLimits, "provider"> | null>;
}

export type ReviewTarget = { type: "uncommittedChanges" } | { type: "baseBranch"; branch: string } | { type: "commit"; sha: string; title: string | null } | { type: "custom"; instructions: string };
