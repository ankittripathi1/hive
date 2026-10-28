import { ACCESS_LABELS, isAccess, type Bee } from "../shared/bee";
import type { CommandResult } from "../shared/commands";
import { DEFAULT_EFFORT } from "../shared/config";
import type { BeeManager } from "./beeManager";
import type { Engine, ReviewTarget, Runtime } from "./engines/types";

// What a built-in command can see and do. BeeManager builds one for each
// command it runs. `bee` is the bee when the command started; after any
// await, use ready() to get it again and check the session didn't change.
export type CommandContext = {
  bee: Bee;
  args: string;
  manager: BeeManager;
  engine: Engine;
  runtime: () => Runtime; // the live session, started if needed
  closeRuntime: () => void;
  save: (bee: Bee) => void;
  current: () => Bee; // the bee now, without checks
  ready: () => Bee; // the bee now; throws if the session changed or got busy
  note: (text: string) => void; // adds a note block to the transcript
  noArgs: () => void; // throws if the command got arguments
};

type Handler = (ctx: CommandContext) => Promise<CommandResult | void> | CommandResult | void;

// Built-in commands, by name. The names match sessionCommands() in
// shared/commands.ts, which lists them for the UI and resolves aliases and
// provider-only commands. Hive runs these itself; they never reach the model.
export const builtinCommands: Record<string, Handler> = {
  clear: (ctx) => freshContext(ctx, true),
  new: (ctx) => freshContext(ctx, false),

  compact: ({ manager, bee, args }) => manager.compact(bee.id, args || undefined),

  async model({ manager, engine, bee, args, ready, current }) {
    if (!args) return { action: "model" };
    const models = await engine.listModels();
    ready();
    const chosen = models.find((m) => m.id === args || m.name.toLowerCase() === args.toLowerCase());
    if (!chosen) throw new Error("Unknown model. Use /model to choose an available model.");
    manager.setModel(bee.id, chosen.id);
    // Keep the effort if the new model supports it; otherwise pick one it does.
    const efforts = chosen.efforts ?? [];
    if (efforts.length && !efforts.includes(current().effort ?? DEFAULT_EFFORT))
      manager.setEffort(bee.id, efforts.includes(DEFAULT_EFFORT) ? DEFAULT_EFFORT : chosen.defaultEffort ?? efforts[0]);
  },

  async reasoning({ manager, engine, bee, args, ready }) {
    if (!args) return { action: "model" };
    const models = await engine.listModels();
    const levels = models.find((m) => m.id === ready().model)?.efforts ?? [];
    if (!levels.includes(args)) throw new Error(`Unsupported reasoning effort. Available: ${levels.join(", ") || "none"}.`);
    manager.setEffort(bee.id, args);
  },

  permissions({ manager, bee, args }) {
    if (!args) return { action: "permissions" };
    if (!isAccess(args)) throw new Error("Use /permissions ask, edits, auto, or all.");
    manager.setAccess(bee.id, args);
  },

  async rename({ bee, args, runtime, ready, current, save }) {
    if (!args) throw new Error("Use /rename <title>.");
    checkTitle(args);
    const live = bee.providerSessionId ? runtime() : undefined;
    if (live?.rename) {
      await live.rename(args);
      ready();
    }
    save({ ...current(), title: args, autoTitle: false });
  },

  status({ bee, engine, noArgs, note }) {
    noArgs();
    note(statusText(bee, engine.name));
  },

  diff: ({ noArgs }) => (noArgs(), { action: "diff" }),
  skills: ({ noArgs }) => (noArgs(), { action: "skills" }),

  archive({ manager, bee, noArgs }) {
    noArgs();
    if (bee.role === "queen") throw new Error("Queen Bee cannot be archived.");
    manager.archive(bee.id);
    return { action: "close" };
  },

  exit({ bee, noArgs, closeRuntime }) {
    noArgs();
    if (bee.role === "queen") throw new Error("Queen Bee is a dedicated conversation; use the sidebar to leave it.");
    closeRuntime();
    return { action: "close" };
  },

  copy({ bee, noArgs }) {
    noArgs();
    const answer = bee.blocks.slice(bee.contextStart ?? 0).findLast((b) => b.kind === "text");
    if (answer?.kind !== "text") throw new Error("There is no completed answer to copy.");
    return { action: "copy", text: answer.text };
  },

  resume({ manager, bee, args }) {
    if (!args) return { action: "resume" };
    const saved = manager.list().find((b) => (b.id === args || b.providerSessionId === args) && b.cwd === bee.cwd && b.provider === bee.provider);
    if (!saved) throw new Error("No matching Hive conversation in this project. Use /resume to choose one.");
    if (saved.archived) manager.unarchive(saved.id);
    return { action: "open", beeId: saved.id };
  },

  async usage({ manager, bee, noArgs, note }) {
    noArgs();
    await manager.refreshLimits(true);
    const limits = manager.listLimits().find((l) => l.provider === bee.provider);
    note(limits
      ? `Subscription usage: ${Math.round(limits.fiveHour * 100)}% of the five-hour window; ${Math.round(limits.sevenDay * 100)}% of the weekly window.`
      : "Subscription usage is unavailable from the provider.");
  },

  async help({ manager, bee, noArgs, note }) {
    noArgs();
    const commands = await manager.listCommands(bee.id);
    note(commands.map((c) => `/${c.name}${c.argumentHint ? ` ${c.argumentHint}` : ""} — ${c.description}`).join("\n"));
  },

  mcp: ({ noArgs, note }) => (noArgs(), note("External MCP servers and connectors are disabled by Hive's context policy. Hive's own Queen tools remain available.")),
  hooks: ({ noArgs, note }) => (noArgs(), note("Native hooks are disabled by Hive's context policy.")),

  init({ manager, bee, noArgs }) {
    noArgs();
    manager.send(bee.id, "Create an AGENTS.md for this project with concise repository-specific instructions. Inspect the codebase first. Preserve any existing instructions and avoid overwriting them.");
  },

  async goal({ bee, args, runtime, note }) {
    if (bee.handoffBrief) throw new Error("Send a message to establish the new provider context before using native goals.");
    const live = runtime();
    if (!live.goal) throw new Error("Native goals are unavailable in this provider.");
    note(await live.goal(args));
  },

  async review({ bee, args, runtime, save, current }) {
    if (bee.handoffBrief) throw new Error("Send a message to establish the new provider context before reviewing.");
    const live = runtime();
    if (!live.review) throw new Error("Native review is unavailable in this provider.");
    const target = reviewTarget(args);
    save({ ...bee, busy: true, blocks: [...bee.blocks, { kind: "note", text: `Native Codex review${args ? `: ${args}` : " of uncommitted changes"}` }] });
    try {
      await live.review(target);
    } catch (error) {
      save({ ...current(), busy: false });
      throw error;
    }
  },

  async fork({ manager, bee, runtime, ready, save, noArgs }) {
    noArgs();
    if (!bee.providerSessionId || bee.handoffBrief) throw new Error("Send a message before forking this session.");
    if (bee.worktree) throw new Error("Forking a Hive-managed worktree is not supported yet. Start a separate worktree session to keep ownership independent.");
    const live = runtime();
    if (!live.fork) throw new Error("Native forking is unavailable in this provider.");
    const sessionId = await live.fork();
    const current = ready();
    const forked = manager.create(current.cwd, current.provider, current.model, { effort: current.effort, access: current.access, title: `${current.title} (fork)` });
    save({ ...forked, providerSessionId: sessionId, contextStart: current.contextStart, transcriptStart: current.transcriptStart, blocks: [...current.blocks] });
    return { action: "open", beeId: forked.id };
  },
};

// Throws unless the text works as a session title.
export function checkTitle(title: string) {
  if (title.length > 200 || /[\r\n]/.test(title)) throw new Error("Use a single-line title of at most 200 characters.");
}

// Starts a new agent context but keeps the Hive transcript. /clear also hides
// earlier messages from view; /new keeps them visible. An argument renames.
function freshContext({ args, closeRuntime, current, save }: CommandContext, hide: boolean) {
  checkTitle(args);
  closeRuntime();
  const bee = current();
  save({
    ...bee, providerSessionId: undefined, handoffBrief: undefined,
    context: undefined, compacting: false, permissionRequests: [],
    title: args || bee.title,
    autoTitle: args ? false : bee.autoTitle,
    contextStart: bee.blocks.length,
    transcriptStart: hide ? bee.blocks.length : bee.transcriptStart,
    blocks: [...bee.blocks, { kind: "note", text: "Started fresh agent context. Earlier messages remain saved in Hive." }],
  });
}

// Reads /review arguments: --base <branch>, --commit <sha>, --uncommitted,
// free text instructions, or nothing (uncommitted changes).
function reviewTarget(args: string): ReviewTarget {
  if (args === "--base" || args === "--commit") throw new Error("Supply a branch or commit after the option.");
  if (args.startsWith("--base ")) return { type: "baseBranch", branch: args.slice(7).trim() };
  if (args.startsWith("--commit ")) return { type: "commit", sha: args.slice(9).trim(), title: null };
  if (args && args !== "--uncommitted") return { type: "custom", instructions: args };
  return { type: "uncommittedChanges" };
}

// The /status note: the session's settings, context and lifetime tokens.
function statusText(bee: Bee, providerName: string): string {
  const context = bee.context
    ? `${bee.context.used.toLocaleString()} / ${bee.context.window.toLocaleString()} tokens${bee.context.estimated ? " (estimated)" : ""}`
    : "not measured";
  const { input, output, cacheRead, cacheWrite } = bee.usage;
  return [
    `Provider: ${providerName}`,
    `Model: ${bee.model}`,
    `Reasoning: ${bee.effort ?? DEFAULT_EFFORT}`,
    `Permissions: ${ACCESS_LABELS[bee.access]}`,
    `Workspace: ${bee.worktree?.path ?? bee.cwd}`,
    `Session: ${bee.providerSessionId ?? "not started"}`,
    `Context: ${context}`,
    `Lifetime tokens: ${input} input, ${output} output, ${cacheRead} cache read, ${cacheWrite} cache write`,
  ].join("\n");
}
