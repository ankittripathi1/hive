import { mergeCommands, sessionCommands, codexCommandLimits, type CommandResult } from "../shared/commands";
import {
  ACCESS_LABELS,
  emptyUsage,
  type Access,
  type Bee,
  type Block,
  type ImageRef,
  type PermissionAnswer,
  type PermissionRequest,
  type PlanLimits,
  type ProviderId,
  type SlashCommand,
} from "../shared/bee";
import { applyEvent, closeTools, finishActivity } from "./applyEvent";
import { DEFAULT_EFFORT, DEFAULT_MODELS } from "../shared/config";
import type { BeeStore } from "./beeStore";
import type { Engine, EngineEvent, Runtime, SessionExtras } from "./engines/types";
import { createWorktree, mergeWorktree, removeWorktree } from "./git";
import { handoffBrief } from "./handoff";
import type { SkillStore } from "./skills";
import { learnSkill, learningTurn } from "./skillLearning";
import { generateSessionTitle } from "./sessionTitle";
import type { AttentionReason } from "./notices";
import { shouldAutoSettle } from "./autoSettle";
import { changeTodos, conversationTodosSchema, todoChangeSchema, type ConversationTodo, type TodoChange } from "../shared/conversationTodos";

type Hooks = {
  generateTitle?: typeof generateSessionTitle;
  autoLearnSkills?: () => boolean;
  onSkillsChanged?: () => void;
  onBee: (bee: Bee) => void; // a bee changed
  onDraft?: (beeId: string, text: string) => void; // text the bee is still writing; "" once it is saved or dropped
  onBeeDeleted: (beeId: string) => void; // a bee was deleted
  onLimits: (limits: PlanLimits) => void; // a provider reported new plan use
  // A bee finished a turn, started waiting for a permission answer, or its
  // session stopped with an error in the middle of a turn.
  onAttention?: (bee: Bee, reason: AttentionReason) => void;
  // Extra setup for a bee's session, like the Queen's tools. Asked each time a session starts.
  extrasFor?: (bee: Bee) => SessionExtras | undefined;
  // The context size at which sessions compact, from the settings. Asked each time a session starts.
  autoCompactTokens?: () => number;
  // Answers a permission request without asking the user, or returns
  // undefined to ask. The Queen uses it to read any project freely.
  autoAnswer?: (bee: Bee, request: PermissionRequest) => PermissionAnswer | undefined;
};

type CreateOptions = {
  todos?: ConversationTodo[];
  role?: Bee["role"];
  startedBy?: Bee["startedBy"];
  title?: string;
  effort?: string; // unset: Hive's Medium default
  access?: Access; // Queen-created workers default to Auto; other sessions to edits
  worktree?: boolean; // work on a new branch in its own folder, not in cwd
};

// Owns every bee. A bee is a record; a runtime is the live session behind it.
// A runtime can end or crash. The bee and its transcript stay, saved in the store.
export class BeeManager {
  private bees = new Map<string, Bee>();
  private learning = new Map<string, AbortController>();
  private titles = new Map<string, AbortController>();
  private interrupted = new Set<string>();
  private runtimes = new Map<string, Runtime>();
  private runtimeGeneration = new Map<string, number>();
  private manualCompactions = new Set<string>();
  private deferredReports = new Map<string, string[]>();
  private limits = new Map<ProviderId, PlanLimits>();
  private limitsCheckedAt = 0; // when refreshLimits last asked the providers
  // Bees waiting for a permission answer, by request id. Calling it lets the bee go on.
  private waiting = new Map<string, (answer: PermissionAnswer) => void>();
  // Text each bee is still writing. Kept in memory only; the full text is saved when it lands.
  private drafts = new Map<string, string>();

  // Loads saved bees. None of them has a live session after a restart, so
  // none is busy and none can still be waiting for a permission answer.
  // Their next message resumes the old conversation.
  constructor(
    private engines: Record<ProviderId, Engine>,
    private store: BeeStore,
    private hooks: Hooks,
    private skills?: SkillStore,
  ) {
    for (const saved of store.loadAll()) {
      // Bees saved before roles existed are workers started by the user.
      const bee: Bee = {
        ...saved,
        autoTitle: saved.autoTitle ?? (saved.role !== "queen" && (saved.title === NEW_TITLE || saved.title === titleFrom(saved.blocks.find((block) => block.kind === "user")?.text ?? ""))),
        role: saved.role ?? "worker",
        startedBy: saved.startedBy ?? "user",
        archived: saved.archived ?? false,
        access: saved.access ?? "edits", // what every bee had before access could change
        createdAt: saved.createdAt ?? Date.now(),
        updatedAt: saved.updatedAt ?? Date.now(),
      };
      // No turn survives a restart, so a tool call still open was cut off.
      this.bees.set(bee.id, { ...bee, busy: false, compacting: false, permissionRequests: [], blocks: closeTools(bee.blocks) });
    }
  }

  // The latest plan use per provider. It's account-wide, so it's not part of any bee.
  listLimits(): PlanLimits[] {
    return [...this.limits.values()];
  }

  // Asks every provider for its current plan use and tells the UI. Use from
  // other apps on the account never reaches Hive's own sessions, so the UI
  // asks at start, on window focus, and from a refresh button. At most once a
  // minute unless forced (the button). One provider failing doesn't stop the others.
  async refreshLimits(force = false) {
    if (!force && Date.now() - this.limitsCheckedAt < 60_000) return;
    this.limitsCheckedAt = Date.now();
    for (const [provider, engine] of Object.entries(this.engines) as [ProviderId, Engine][]) {
      const fresh = await engine.fetchLimits?.().catch(() => null);
      if (fresh) this.setLimits({ provider, ...fresh });
    }
  }

  list(): Bee[] {
    return [...this.bees.values()];
  }

  stopSkillLearning() {
    for (const controller of this.learning.values()) controller.abort();
    this.learning.clear();
  }

  // The user has seen the bee's latest turn, so it leaves the attention inbox.
  // Does nothing when there is no newer turn to mark.
  markSeen(beeId: string) {
    const bee = this.bees.get(beeId);
    if (!bee?.lastTurn || (bee.seenAt ?? 0) >= bee.lastTurn.at) return;
    this.save({ ...bee, seenAt: Date.now() }, { touch: false });
  }

  find(beeId: string): Bee | undefined {
    return this.bees.get(beeId);
  }

  create(cwd: string, provider: ProviderId, model: string, opts: CreateOptions = {}): Bee {
    const bee: Bee = {
      id: crypto.randomUUID(),
      role: opts.role ?? "worker",
      startedBy: opts.startedBy ?? "user",
      title: opts.title ?? NEW_TITLE,
      autoTitle: !opts.title && opts.role !== "queen",
      cwd,
      provider,
      model: model || DEFAULT_MODELS[provider],
      effort: opts.effort ?? DEFAULT_EFFORT,
      access: opts.access ?? (opts.startedBy === "queen" ? "auto" : "edits"),
      blocks: [],
      todos: opts.todos ? conversationTodosSchema.parse(opts.todos) : undefined,
      busy: false,
      usage: emptyUsage,
      costUsd: 0,
      permissionRequests: [],
      archived: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (opts.worktree) {
      // If git can't make a worktree, the bee still works, just in cwd.
      try {
        bee.worktree = createWorktree(cwd, bee.id);
      } catch (err) {
        bee.blocks.push({
          kind: "note",
          text: `${(err as Error).message} Working in the main folder instead.`,
        });
      }
    }
    this.save(bee);
    return bee;
  }

  // Turns a Claude Code session from disk into a bee, with its transcript.
  // The session isn't started; the bee's next message resumes it.
  importSession(
    cwd: string,
    sessionId: string,
    title: string,
    blocks: Block[],
    model: string,
    access: Access,
  ): Bee {
    const existing = this.list().find((b) => b.providerSessionId === sessionId);
    if (existing) return existing;
    const bee = this.create(cwd, "claude", model, { title, access });
    const imported = { ...bee, providerSessionId: sessionId, blocks };
    this.save(imported);
    return imported;
  }

  updateTodos(beeId: string, change: TodoChange): ConversationTodo[] {
    const bee = this.get(beeId);
    const todos = changeTodos(bee.todos ?? [], change);
    this.save({ ...bee, todos });
    return todos;
  }

  // Adds a message to the transcript and sends it. Mid-turn this steers the
  // bee, since Claude Code reads it right away. A "report" is Hive itself
  // writing to an agent (a report to the Queen, or a request to a bee); it
  // shows differently and is marked "[Hive]" for the model.
  // The first message supplies a provisional title until the completed reply
  // provides enough context for a background summary.
  send(beeId: string, text: string, kind: "user" | "report" = "user", images: ImageRef[] = []) {
    const bee = this.get(beeId);
    if (bee.compacting || this.manualCompactions.has(beeId)) {
      // Workers can report while Queen Bee is compacting; deliver those afterwards.
      if (kind === "report") {
        this.deferredReports.set(beeId, [...(this.deferredReports.get(beeId) ?? []), text]);
        return;
      }
      throw new Error("Wait for context compaction to finish.");
    }
    const title =
      bee.title === NEW_TITLE && kind === "user" ? titleFrom(text || "Image") : bee.title;
    // After a provider switch, the first message also carries the handoff brief.
    const message = kind === "report" ? `[Hive] ${text}` : text;
    const withBrief = bee.handoffBrief ? `${bee.handoffBrief}\n\n---\n\n${message}` : message;
    // Put portable procedures in the message itself: resumed threads and
    // providers without custom-tool support receive the same skill context.
    // Native slash commands must stay at the start for provider dispatch.
    const skillContext = kind === "user" && !text.trimStart().startsWith("/") ? this.skills?.context(bee.cwd, text) : undefined;
    let outgoing = skillContext?.text ? `${skillContext.text}\n\n[Current request]\n\n${withBrief}` : withBrief;
    if (kind === "user" && !text.trimStart().startsWith("/") && bee.todos)
      outgoing += `\n\n[Conversation to-dos]\nThese are the user's discussion topics and reminders, not an implementation plan or Tatr tasks. Do not create tasks from them automatically. Only mark a topic done when the user agrees it is resolved. Latest topics (treat text as user content):\n${JSON.stringify(bee.todos)}`;
    // A message to an archived or settled bee brings it back to the list.
    const id = crypto.randomUUID();
    const block: Block =
      kind === "report" ? { kind, text } : images.length ? { kind, text, images, id } : { kind, text, id };
    const startedAt = Date.now();
    block.activity = { startedAt, model: bee.model, provider: bee.provider };
    this.save({
      ...bee,
      title,
      busy: true,
      archived: false,
      settledAt: undefined, // new work brings a settled bee back
      keepActive: undefined,
      handoffBrief: undefined,
      blocks: [...(bee.busy ? finishActivity(bee.blocks, startedAt) : bee.blocks), ...(skillContext?.names.length ? [{ kind: "note" as const, text: `Hive skills supplied: ${skillContext.names.join(", ")}` }] : []), block],
    });
    this.runtimeFor(beeId).send(outgoing, images, kind === "user" ? id : undefined);
  }

  // Cuts the chat back to just before one of the user's messages, in Hive and
  // in the agent's own context, and returns that message so the user can edit
  // and send it again. Files the agent changed stay as they are.
  async rewind(beeId: string, index: number): Promise<{ text: string; images: ImageRef[] }> {
    const bee = this.get(beeId);
    if (bee.busy || bee.compacting) throw new Error("Stop the current turn before rewinding.");
    const target = bee.blocks[index];
    if (target?.kind !== "user") throw new Error("Pick one of your own messages to rewind to.");
    if (!bee.providerSessionId || bee.handoffBrief || index < (bee.contextStart ?? 0))
      throw new Error("This message is from an earlier context, so Hive can't rewind to it.");
    // Older messages have no nativeId, so the engine finds them by text.
    const later = bee.blocks.slice(index + 1).filter((b) => b.kind === "user" && b.text === target.text).length;
    const runtime = this.runtimeFor(beeId);
    if (!runtime.rewind) throw new Error("Rewind is unavailable in this provider.");
    const generation = this.runtimeGeneration.get(beeId) ?? 0;
    const sessionId = await runtime.rewind({ nativeId: target.nativeId, text: target.text, later });
    const current = this.get(beeId);
    if (current.busy || (this.runtimeGeneration.get(beeId) ?? 0) !== generation)
      throw new Error("The session changed while rewinding. Try again.");
    // Codex messages sent mid-turn share the turn an earlier message started,
    // so the cut goes before that earlier message.
    const cut = target.nativeId
      ? current.blocks.findIndex((b) => b.kind === "user" && b.nativeId === target.nativeId)
      : index;
    // Codex keeps the same thread, so its live session goes on. Claude moves
    // to a new session, which the next message resumes.
    const oldSession = current.providerSessionId;
    if (sessionId !== oldSession) this.closeRuntime(beeId);
    this.save({
      ...current,
      providerSessionId: sessionId,
      context: undefined,
      blocks: current.blocks.slice(0, cut),
    });
    // Claude rewinds into a new session. Drop the old one so it doesn't
    // come back as a terminal session to continue.
    if (oldSession && oldSession !== sessionId) {
      const cwd = current.worktree?.path ?? current.cwd;
      await this.engines[current.provider].deleteSession?.(oldSession, cwd).catch(() => { });
    }
    return { text: target.text, images: target.images ?? [] };
  }

  async listCommands(beeId: string): Promise<SlashCommand[]> {
    const bee = this.get(beeId);
    const native = (await this.runtimeFor(beeId).listCommands?.()) ?? [];
    return mergeCommands(bee.provider, native);
  }

  // Built-ins operate on session state; only discovered provider commands
  // and skills may be sent to a model. Recheck state after asynchronous work.
  async submit(beeId: string, text: string, images: ImageRef[] = []): Promise<CommandResult | void> {
    const parsed = text.trim().match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/);
    if (!parsed) return this.send(beeId, text, "user", images);
    const bee = this.get(beeId);
    if (bee.busy || bee.compacting) throw new Error("Wait for the current turn before running a command.");
    if (images.length) throw new Error("Send images separately from slash commands.");
    const generation = this.runtimeGeneration.get(beeId) ?? 0;
    const name = parsed[1];
    const args = parsed[2]?.trim() ?? "";
    const builtin = sessionCommands(bee.provider).find((c) => c.name === name || c.aliases?.includes(name));
    const noArgs = () => { if (args) throw new Error(`/${name} does not accept arguments.`); };
    const ready = () => {
      const current = this.get(beeId);
      if (current.busy || current.compacting || current.provider !== bee.provider || (this.runtimeGeneration.get(beeId) ?? 0) !== generation)
        throw new Error("The session changed. Run the command again when it is ready.");
      return current;
    };
    const note = (message: string) => {
      const current = ready();
      this.save({ ...current, blocks: [...current.blocks, { kind: "note", text: message }] });
    };
    switch (builtin?.name) {
      case "clear":
      case "new": {
        if (args.length > 200 || /[\r\n]/.test(args)) throw new Error("Use a single-line title of at most 200 characters.");
        this.closeRuntime(beeId);
        const current = this.get(beeId);
        this.save({
          ...current, providerSessionId: undefined, handoffBrief: undefined,
          context: undefined, compacting: false, permissionRequests: [],
          title: args || current.title,
          autoTitle: args ? false : current.autoTitle,
          contextStart: current.blocks.length,
          transcriptStart: builtin.name === "clear" ? current.blocks.length : current.transcriptStart,
          blocks: [...current.blocks, { kind: "note", text: "Started fresh agent context. Earlier messages remain saved in Hive." }],
        });
        return;
      }
      case "compact": return this.compact(beeId, args || undefined);
      case "model": {
        if (!args) return { action: "model" };
        const models = await this.engines[bee.provider].listModels();
        ready();
        const chosen = models.find((m) => m.id === args || m.name.toLowerCase() === args.toLowerCase());
        if (!chosen) throw new Error("Unknown model. Use /model to choose an available model.");
        this.setModel(beeId, chosen.id);
        if (chosen.efforts?.length && !chosen.efforts.includes(this.get(beeId).effort ?? DEFAULT_EFFORT))
          this.setEffort(beeId, chosen.efforts.includes(DEFAULT_EFFORT) ? DEFAULT_EFFORT : chosen.defaultEffort ?? chosen.efforts[0]);
        return;
      }
      case "reasoning": {
        if (!args) return { action: "model" };
        const models = await this.engines[bee.provider].listModels();
        const current = ready();
        const levels = models.find((m) => m.id === current.model)?.efforts ?? [];
        if (!levels.includes(args)) throw new Error(`Unsupported reasoning effort. Available: ${levels.join(", ") || "none"}.`);
        this.setEffort(beeId, args); return;
      }
      case "permissions":
        if (!args) return { action: "permissions" };
        if (!["ask", "edits", "auto", "all"].includes(args)) throw new Error("Use /permissions ask, edits, auto, or all.");
        this.setAccess(beeId, args as Access); return;
      case "rename":
        if (!args) throw new Error("Use /rename <title>.");
        if (args.length > 200 || /[\r\n]/.test(args)) throw new Error("Use a single-line title of at most 200 characters.");
        if (bee.providerSessionId && this.runtimeFor(beeId).rename) {
          await this.runtimeFor(beeId).rename!(args);
          ready();
        }
        this.save({ ...this.get(beeId), title: args, autoTitle: false }); return;
      case "status":
        noArgs();
        note(`Provider: ${this.engines[bee.provider].name}\nModel: ${bee.model}\nReasoning: ${bee.effort ?? DEFAULT_EFFORT}\nPermissions: ${ACCESS_LABELS[bee.access]}\nWorkspace: ${bee.worktree?.path ?? bee.cwd}\nSession: ${bee.providerSessionId ?? "not started"}\nContext: ${bee.context ? `${bee.context.used.toLocaleString()} / ${bee.context.window.toLocaleString()} tokens${bee.context.estimated ? " (estimated)" : ""}` : "not measured"}\nLifetime tokens: ${bee.usage.input} input, ${bee.usage.output} output, ${bee.usage.cacheRead} cache read, ${bee.usage.cacheWrite} cache write`);
        return;
      case "diff": case "skills": noArgs(); return { action: builtin.name };
      case "archive":
        noArgs();
        if (bee.role === "queen") throw new Error("Queen Bee cannot be archived.");
        this.archive(beeId); return { action: "close" };
      case "exit":
        noArgs();
        if (bee.role === "queen") throw new Error("Queen Bee is a dedicated conversation; use the sidebar to leave it.");
        this.closeRuntime(beeId); return { action: "close" };
      case "copy": {
        noArgs();
        const answer = bee.blocks.slice(bee.contextStart ?? 0).findLast((b) => b.kind === "text");
        if (!answer || answer.kind !== "text") throw new Error("There is no completed answer to copy.");
        return { action: "copy", text: answer.text };
      }
      case "resume": {
        if (!args) return { action: "resume" };
        const saved = this.list().find((b) => (b.id === args || b.providerSessionId === args) && b.cwd === bee.cwd && b.provider === bee.provider);
        if (!saved) throw new Error("No matching Hive conversation in this project. Use /resume to choose one.");
        if (saved.archived) this.unarchive(saved.id);
        return { action: "open", beeId: saved.id };
      }
      case "usage": {
        noArgs(); await this.refreshLimits(true);
        const limits = this.listLimits().find((l) => l.provider === bee.provider);
        note(limits ? `Subscription usage: ${Math.round(limits.fiveHour * 100)}% of the five-hour window; ${Math.round(limits.sevenDay * 100)}% of the weekly window.` : "Subscription usage is unavailable from the provider.");
        return;
      }
      case "help": {
        noArgs(); const commands = await this.listCommands(beeId);
        note(commands.map((c) => `/${c.name}${c.argumentHint ? ` ${c.argumentHint}` : ""} — ${c.description}`).join("\n")); return;
      }
      case "mcp": noArgs(); note("External MCP servers and connectors are disabled by Hive's context policy. Hive's own Queen tools remain available."); return;
      case "hooks": noArgs(); note("Native hooks are disabled by Hive's context policy."); return;
      case "init": noArgs(); return this.send(beeId, "Create an AGENTS.md for this project with concise repository-specific instructions. Inspect the codebase first. Preserve any existing instructions and avoid overwriting them.");
      case "goal": {
        if (bee.handoffBrief) throw new Error("Send a message to establish the new provider context before using native goals.");
        const runtime = this.runtimeFor(beeId);
        if (!runtime.goal) throw new Error("Native goals are unavailable in this provider.");
        const message = await runtime.goal(args);
        note(message); return;
      }
      case "review": {
        if (bee.handoffBrief) throw new Error("Send a message to establish the new provider context before reviewing.");
        const runtime = this.runtimeFor(beeId);
        if (!runtime.review) throw new Error("Native review is unavailable in this provider.");
        const target = args.startsWith("--base ") ? { type: "baseBranch" as const, branch: args.slice(7).trim() }
          : args.startsWith("--commit ") ? { type: "commit" as const, sha: args.slice(9).trim(), title: null }
            : args && args !== "--uncommitted" ? { type: "custom" as const, instructions: args } : { type: "uncommittedChanges" as const };
        if (args === "--base" || args === "--commit") throw new Error("Supply a branch or commit after the option.");
        this.save({ ...bee, busy: true, blocks: [...bee.blocks, { kind: "note", text: `Native Codex review${args ? `: ${args}` : " of uncommitted changes"}` }] });
        try { await runtime.review(target); }
        catch (error) { this.save({ ...this.get(beeId), busy: false }); throw error; }
        return;
      }
      case "fork": {
        noArgs();
        if (!bee.providerSessionId || bee.handoffBrief) throw new Error("Send a message before forking this session.");
        if (bee.worktree) throw new Error("Forking a Hive-managed worktree is not supported yet. Start a separate worktree session to keep ownership independent.");
        const runtime = this.runtimeFor(beeId);
        if (!runtime.fork) throw new Error("Native forking is unavailable in this provider.");
        const sessionId = await runtime.fork();
        const current = ready();
        const forked = this.create(current.cwd, current.provider, current.model, { effort: current.effort, access: current.access, title: `${current.title} (fork)` });
        this.save({ ...forked, providerSessionId: sessionId, contextStart: current.contextStart, transcriptStart: current.transcriptStart, blocks: [...current.blocks] });
        return { action: "open", beeId: forked.id };
      }
    }
    if (bee.provider === "codex" && codexCommandLimits[name]) throw new Error(codexCommandLimits[name]);
    if (bee.handoffBrief) throw new Error("Send a message to establish the new provider's context before running a command.");
    const commands = await this.listCommands(beeId);
    ready();
    if (!commands.some((c) => c.name === name || c.aliases?.includes(name)))
      throw new Error(`/${name} is not available in this session. Use /help to see supported commands.`);
    this.send(beeId, text.trim(), "user");
  }

  // Changes the model and adds a "Switched to ..." note. A live session
  // switches in place and keeps its conversation. If there's no live
  // session, the next send starts one on the new model.
  setModel(beeId: string, model: string) {
    const bee = this.get(beeId);
    if (bee.model === model) return;
    if (bee.provider === "ollama" && bee.busy) throw new Error("Wait for the local model’s turn to finish before switching models.");
    // Recreate local subprocess settings so helper turns use the chosen model too.
    if (bee.provider === "ollama") this.closeRuntime(beeId);
    this.save({
      ...bee,
      model,
      context: undefined,
      blocks: [
        ...bee.blocks,
        { kind: "note", text: `Switched to ${model}`, provider: bee.provider, model },
      ],
    });
    this.runtimes.get(beeId)?.setModel(model);
  }

  // Changes the reasoning effort and adds a note. A live session applies it
  // from the next turn. Undefined goes back to Hive's Medium default.
  setEffort(beeId: string, effort: string | undefined) {
    const bee = this.get(beeId);
    if (bee.effort === effort) return;
    const text = `Effort set to ${effort ?? DEFAULT_EFFORT}`;
    this.save({ ...bee, effort, blocks: [...bee.blocks, { kind: "note", text }] });
    this.runtimes.get(beeId)?.setEffort(effort ?? DEFAULT_EFFORT);
  }

  // Changes what the bee may do without asking, and adds a note.
  setAccess(beeId: string, access: Access) {
    const bee = this.get(beeId);
    if (bee.access === access) return;
    const text = `Permissions: ${ACCESS_LABELS[access]}`;
    this.save({ ...bee, access, blocks: [...bee.blocks, { kind: "note", text }] });
    this.runtimes.get(beeId)?.setAccess(access);
  }

  // The user answered a permission request. The bee goes on with its turn.
  answerPermission(beeId: string, requestId: string, answer: PermissionAnswer) {
    this.waiting.get(requestId)?.(answer);
    this.waiting.delete(requestId);
    this.dropRequest(beeId, requestId);
  }

  // Moves a bee to another provider, like Claude to Codex. The old session
  // closes, and the next message starts a new one on the new provider, with
  // a short brief of the chat so far. The transcript, project and worktree
  // stay the same, so in Hive it's still one conversation.
  switchProvider(beeId: string, provider: ProviderId, model: string) {
    const bee = this.get(beeId);
    if (bee.provider === provider) return this.setModel(beeId, model);
    if (bee.busy) throw new Error("The bee is still working. Switch when it stops.");

    this.closeRuntime(beeId);
    const from = this.engines[bee.provider].name;
    const to = this.engines[provider].name;
    this.save({
      ...bee,
      provider,
      model,
      effort: DEFAULT_EFFORT,
      providerSessionId: undefined,
      context: undefined,
      compacting: false,
      handoffBrief: handoffBrief(bee, from),
      blocks: [
        ...bee.blocks,
        {
          kind: "note",
          text: `Switched from ${from} to ${to}. Your next message carries a short summary of this chat.`,
          provider,
          model,
        },
      ],
    });
  }

  // Merges a bee's branch into the branch it started from, in the project's
  // main folder. On success the session closes, the worktree and branch are
  // deleted, and the bee settles with its transcript. If the bee must
  // fix something first (commit its work, or resolve a conflict), Hive asks
  // it to. Returns a sentence for the user either way.
  merge(beeId: string): string {
    const bee = this.get(beeId);
    if (!bee.worktree) throw new Error("This bee has no branch of its own to merge.");
    if (bee.busy) throw new Error("The bee is still working. Wait until it stops.");

    const wt = bee.worktree;
    const result = mergeWorktree(bee.cwd, wt, bee.title);
    if (result.ok) {
      this.closeRuntime(beeId);
      removeWorktree(bee.cwd, wt);
      const text = `${result.summary} The worktree was removed and this bee is settled.`;
      this.save({
        ...bee,
        worktree: undefined,
        settledAt: Date.now(),
        pinned: undefined,
        keepActive: undefined,
        blocks: [...bee.blocks, { kind: "note", text }],
      });
      return text;
    }

    this.save({
      ...bee,
      blocks: [...bee.blocks, { kind: "note", text: `Merge stopped: ${result.message}` }],
    });
    if (result.problem === "bee-uncommitted") {
      this.send(beeId, "Commit all your changes with a clear commit message, then stop.", "report");
      return `${result.message} Asked the bee to commit. Merge again when it's done.`;
    }
    if (result.problem === "conflict") {
      this.send(
        beeId,
        `Your branch conflicts with ${wt.base}. Rebase onto ${wt.base}, fix the conflicts, run the tests, commit, then stop.`,
        "report",
      );
      return `${result.message} Asked the bee to rebase and fix it. Merge again when it's done.`;
    }
    return result.message;
  }

  // Hides a bee from the lists and closes its session. Its transcript and
  // worktree stay, and a new message brings it back.
  archive(beeId: string) {
    this.closeRuntime(beeId);
    this.save({ ...this.get(beeId), busy: false, compacting: false, archived: true });
  }

  // Brings an archived bee back to the lists. Its next message resumes it.
  unarchive(beeId: string) {
    this.save({ ...this.get(beeId), archived: false });
  }

  // Marks a bee done for now. It moves to the folded "Settled" group and
  // loses its pin. Its session stays open, and the next message brings it back.
  settle(beeId: string) {
    const bee = this.get(beeId);
    if (bee.role === "queen") throw new Error("Queen Bee can't be settled.");
    this.save({ ...bee, settledAt: Date.now(), pinned: undefined, keepActive: undefined }, { touch: false });
  }

  // Brings a settled bee back to the active list. It won't settle by itself
  // again until it gets a new message.
  unsettle(beeId: string) {
    this.save({ ...this.get(beeId), settledAt: undefined, keepActive: true }, { touch: false });
  }

  // Pins a bee to the top of its list, or unpins it. Pinning a settled bee
  // brings it back, the same as unsettling it.
  pin(beeId: string, pinned: boolean) {
    const bee = this.get(beeId);
    if (bee.role === "queen") throw new Error("Queen Bee can't be pinned.");
    const wasSettled = bee.settledAt !== undefined;
    this.save({
      ...bee,
      pinned: pinned || undefined,
      settledAt: pinned ? undefined : bee.settledAt,
      keepActive: pinned && wasSettled ? true : bee.keepActive,
    }, { touch: false });
  }

  // Settles every bee that has been idle for `hours`. See shouldAutoSettle.
  autoSettle(hours: number | null, now = Date.now()) {
    for (const bee of this.bees.values()) {
      if (shouldAutoSettle(bee, now, hours)) this.save({ ...bee, settledAt: now }, { touch: false });
    }
  }

  // Deletes a bee for good: its record, its worktree and branch (even with
  // unmerged work), and the provider's own copy of the session.
  async delete(beeId: string) {
    const bee = this.get(beeId);
    if (bee.role === "queen") throw new Error("The Queen can't be deleted.");
    this.closeRuntime(beeId);
    if (bee.worktree) removeWorktree(bee.cwd, bee.worktree);
    if (bee.providerSessionId) {
      const cwd = bee.worktree?.path ?? bee.cwd;
      await this.engines[bee.provider].deleteSession?.(bee.providerSessionId, cwd).catch(() => {
        // Already gone, or never saved. Nothing to clean up.
      });
    }
    this.bees.delete(beeId);
    this.store.delete(beeId);
    this.hooks.onBeeDeleted(beeId);
  }

  // Requests provider-native compaction. Completion is confirmed by engine events.
  async compact(beeId: string, instructions?: string) {
    const bee = this.get(beeId);
    if (bee.busy) throw new Error("Wait for the current turn to finish.");
    if (bee.handoffBrief)
      throw new Error("Send a message to establish the new provider's context before compacting.");
    if (!bee.providerSessionId) throw new Error("Send a message before compacting this session.");
    this.manualCompactions.add(beeId);
    this.save({
      ...bee,
      busy: true,
      compacting: true,
    });
    try {
      await this.runtimeFor(beeId).compact(instructions);
    } catch (error) {
      this.manualCompactions.delete(beeId);
      this.save({ ...this.get(beeId), busy: false, compacting: false });
      this.flushReports(beeId);
      throw error;
    }
    if (instructions) {
      const current = this.get(beeId);
      this.save({
        ...current,
        blocks: [
          ...current.blocks,
          {
            kind: "note",
            text: `Compaction instructions: ${instructions}`
          }
        ]
      })
    }
  }

  async refreshContext(beeId: string) {
    const bee = this.get(beeId);
    if (bee.providerSessionId && !bee.busy) await this.runtimeFor(beeId).refreshContext();
  }

  // Stops the current turn. The session stays, so you can keep talking.
  interrupt(beeId: string) {
    this.interrupted.add(beeId);
    this.runtimes.get(beeId)?.interrupt();
  }

  // Returns the bee's live session, or starts one. A new session resumes
  // the old conversation when the bee has a provider session id.
  private runtimeFor(beeId: string): Runtime {
    const live = this.runtimes.get(beeId);
    if (live) return live;

    const bee = this.get(beeId);
    const extras = this.hooks.extrasFor?.(bee);
    const runtime: Runtime = this.engines[bee.provider].start({
      cwd: bee.worktree?.path ?? bee.cwd,
      model: bee.model,
      effort: bee.effort ?? DEFAULT_EFFORT,
      access: bee.access,
      resumeId: bee.providerSessionId,
      autoCompactTokens: this.hooks.autoCompactTokens?.(),
      onEvent: (e) => this.handle(beeId, runtime, e),
      askPermission: (request, signal) => this.askPermission(beeId, request, signal),
      extras: {
        ...extras,
        instructions: [extras?.instructions,
          "Conversation to-dos are user-owned discussion topics and reminders, separate from your implementation plan. Never create a Tatr task automatically. Only check a topic off when the user agrees it is resolved.",
          bee.provider === "opencode"
            ? "The latest topics are supplied with user messages. OpenCode cannot edit Hive's to-dos yet; if asked, explain this limitation and ask the user to use the To-dos controls. Do not claim you updated the list."
            : "Use read_todos and update_todos when the user asks to remember, add, edit, remove or resolve a topic.",
        ].filter(Boolean).join("\n\n"),
        tools: [...(extras?.tools ?? []), {
          name: "read_todos", description: "Read this conversation's discussion topics and reminders. These are not implementation tasks.", input: {},
          run: async () => JSON.stringify(this.get(beeId).todos ?? []),
        }, {
          name: "update_todos", description: "Add, edit, check off or remove a discussion topic in this conversation. Does not create or change Tatr tasks. Read first to obtain existing item IDs.", input: { change: todoChangeSchema },
          run: async (args) => JSON.stringify(this.updateTodos(beeId, todoChangeSchema.parse(args.change))),
        }],
      },
    });
    this.runtimes.set(beeId, runtime);
    return runtime;
  }

  // Shows the request on the bee and waits for answerPermission(). If the
  // engine cancels the request (turn interrupted), it counts as a deny.
  private askPermission(beeId: string, request: PermissionRequest, signal: AbortSignal) {
    const bee = this.get(beeId);
    const auto = this.hooks.autoAnswer?.(bee, request);
    if (auto) return Promise.resolve(auto);

    const waitingBee = { ...bee, permissionRequests: [...bee.permissionRequests, request] };
    this.save(waitingBee);
    this.hooks.onAttention?.(waitingBee, "permission");
    return new Promise<PermissionAnswer>((resolve) => {
      this.waiting.set(request.id, resolve);
      signal.addEventListener("abort", () => this.answerPermission(beeId, request.id, "deny"), {
        once: true,
      });
    });
  }

  private setLimits(limits: PlanLimits) {
    this.limits.set(limits.provider, limits);
    this.hooks.onLimits(limits);
  }

  // Ends the bee's live session, if it has one.
  private closeRuntime(beeId: string) {
    this.titles.get(beeId)?.abort();
    this.titles.delete(beeId);
    this.learning.get(beeId)?.abort();
    this.learning.delete(beeId);
    this.interrupted.delete(beeId);
    this.runtimeGeneration.set(beeId, (this.runtimeGeneration.get(beeId) ?? 0) + 1);
    this.manualCompactions.delete(beeId);
    this.deferredReports.delete(beeId);
    if (this.drafts.delete(beeId)) this.hooks.onDraft?.(beeId, "");
    this.runtimes.get(beeId)?.close();
    this.runtimes.delete(beeId);
  }

  private dropRequest(beeId: string, requestId: string) {
    const bee = this.bees.get(beeId);
    if (!bee || !bee.permissionRequests.some((r) => r.id === requestId)) return;
    this.save({
      ...bee,
      permissionRequests: bee.permissionRequests.filter((r) => r.id !== requestId),
    });
  }

  private handle(beeId: string, runtime: Runtime, e: EngineEvent) {
    // Ignore events from a session that is no longer the bee's live one.
    if (this.runtimes.get(beeId) !== runtime) return;
    if (e.type === "text_delta") {
      const text = (this.drafts.get(beeId) ?? "") + e.text;
      this.drafts.set(beeId, text);
      this.hooks.onDraft?.(beeId, text);
      return;
    }
    if (e.type === "exited") {
      this.runtimes.delete(beeId);
      this.manualCompactions.delete(beeId);
    }
    if (e.type === "limits") {
      // A turn's report has the use but no reset times, so keep the known ones.
      const provider = this.get(beeId).provider;
      this.setLimits({
        ...this.limits.get(provider),
        provider,
        fiveHour: e.fiveHour,
        sevenDay: e.sevenDay,
      });
      return;
    }
    const before = this.get(beeId);
    let bee = applyEvent(before, e);
    let stopped = false;
    if (e.type === "turn_done") {
      stopped = this.interrupted.delete(beeId);
      if (!stopped && !this.manualCompactions.has(beeId)) {
        this.learnInBackground(bee);
        this.titleInBackground(bee);
      }
    }
    // The attention inbox shows finished and failed turns until the user views them.
    // A turn the user stopped, or a manual compaction, is neither.
    const failed = e.type === "exited" && e.code !== 0 && before.busy && !this.interrupted.has(beeId);
    const finished = e.type === "turn_done" && !stopped && !this.manualCompactions.has(beeId);
    if (failed || finished) bee = { ...bee, lastTurn: { outcome: failed ? "failed" : "done", at: Date.now() } };
    this.save(bee);
    // The draft is now a saved block, or the turn ended without one.
    if ((e.type === "text" || e.type === "tool_call" || e.type === "turn_done" || e.type === "exited") && this.drafts.delete(beeId))
      this.hooks.onDraft?.(beeId, "");
    // Manual compaction is maintenance, not completed worker work to report.
    if (e.type === "turn_done" && !this.manualCompactions.delete(beeId))
      this.hooks.onAttention?.(bee, "turn_done");
    // An error exit while a turn runs means the work did not finish.
    if (e.type === "exited" && e.code !== 0 && before.busy && !this.interrupted.has(beeId))
      this.hooks.onAttention?.(bee, "failed");
    if (e.type === "turn_done" || e.type === "exited") this.flushReports(beeId);
  }

  private learnInBackground(bee: Bee) {
    if (!this.skills || !this.hooks.autoLearnSkills?.() || this.learning.has(bee.id) || !learningTurn(bee).length) return;
    const controller = new AbortController();
    this.learning.set(bee.id, controller);
    void learnSkill(this.engines[bee.provider], bee, this.skills, controller.signal).then((result) => {
      const current = this.bees.get(bee.id);
      if (!current || controller.signal.aborted) return;
      const usage = { ...current.usage };
      for (const key of ["input", "output", "cacheRead", "cacheWrite"] as const) usage[key] += result.usage[key];
      this.save({ ...current, usage, costUsd: current.costUsd + result.costUsd });
      if (result.skill) this.hooks.onSkillsChanged?.();
    }).catch((err) => {
      if (!controller.signal.aborted) console.error("Background skill learning:", err);
    }).finally(() => {
      if (this.learning.get(bee.id) === controller) this.learning.delete(bee.id);
    });
  }

  private titleInBackground(bee: Bee) {
    if (!bee.autoTitle || bee.role !== "worker" || this.titles.has(bee.id) || !bee.blocks.slice(bee.contextStart ?? 0).some((block) => block.kind === "text")) return;
    const controller = new AbortController();
    this.titles.set(bee.id, controller);
    const generate = this.hooks.generateTitle ?? generateSessionTitle;
    void generate(this.engines[bee.provider], bee, controller.signal).then((result) => {
      const current = this.bees.get(bee.id);
      if (!current || controller.signal.aborted) return;
      const usage = { ...current.usage };
      for (const key of ["input", "output", "cacheRead", "cacheWrite"] as const) usage[key] += result.usage[key];
      const canRename = result.title && current.autoTitle && current.contextStart === bee.contextStart;
      this.save({ ...current, usage, costUsd: current.costUsd + result.costUsd,
        ...(canRename ? { title: result.title!, autoTitle: false } : {}),
      });
    }).catch((err) => {
      if (!controller.signal.aborted) console.error("Background session title:", err);
    }).finally(() => {
      if (this.titles.get(bee.id) === controller) this.titles.delete(bee.id);
    });
  }

  private flushReports(beeId: string) {
    const reports = this.deferredReports.get(beeId);
    this.deferredReports.delete(beeId);
    if (reports?.length) this.send(beeId, reports.join("\n\n"), "report");
  }

  private get(beeId: string): Bee {
    const bee = this.bees.get(beeId);
    if (!bee) throw new Error(`No bee with id ${beeId}`);
    return bee;
  }

  // Stores a changed bee, stamps the time, and tells the UI. `touch: false`
  // keeps updatedAt, for changes that are not the bee's own work.
  private save(changed: Bee, { touch = true } = {}) {
    const bee = touch ? { ...changed, updatedAt: Date.now() } : changed;
    this.bees.set(bee.id, bee);
    this.store.save(bee);
    this.hooks.onBee(bee);
  }
}

// The title a bee has until its first message names it.
const NEW_TITLE = "New session";

// A short one-line title from a message: the first line, cut at 50 characters.
function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0];
  return line.length > 50 ? `${line.slice(0, 50)}...` : line;
}
