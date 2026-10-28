import { findCommand, mergeCommands, sessionCommands, codexCommandLimits, type CommandResult } from "../shared/commands";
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
  type Usage,
} from "../shared/bee";
import { addUsage, applyEvent, closeTools, finishActivity } from "./applyEvent";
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
import { changeTodos, conversationTodosSchema, type ConversationTodo, type TodoChange } from "../shared/conversationTodos";
import { LiveSession } from "./liveSession";
import { builtinCommands, type CommandContext } from "./slashCommands";
import { todoContext, withTodoTools } from "./todoTools";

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
  // The live, unsaved side of each bee. See LiveSession.
  private sessions = new Map<string, LiveSession>();
  private limits = new Map<ProviderId, PlanLimits>();
  private limitsCheckedAt = 0; // when refreshLimits last asked the providers
  // Bees waiting for a permission answer, by request id. Calling it lets the bee go on.
  private waiting = new Map<string, (answer: PermissionAnswer) => void>();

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
      const bee = restore(saved);
      this.bees.set(bee.id, bee);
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
    for (const live of this.sessions.values()) {
      live.learningJob?.abort();
      live.learningJob = undefined;
    }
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
    const live = this.live(beeId);
    if (bee.compacting || live.manualCompaction) {
      // Workers can report while Queen Bee is compacting; deliver those afterwards.
      if (kind === "report") {
        live.reports.push(text);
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
    const plainUserText = kind === "user" && !text.trimStart().startsWith("/");
    const skillContext = plainUserText ? this.skills?.context(bee.cwd, text) : undefined;
    let outgoing = skillContext?.text ? `${skillContext.text}\n\n[Current request]\n\n${withBrief}` : withBrief;
    if (plainUserText && bee.todos) outgoing += todoContext(bee.todos);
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
    const live = this.live(beeId);
    const generation = live.generation;
    const sessionId = await runtime.rewind({ nativeId: target.nativeId, text: target.text, later });
    const current = this.get(beeId);
    if (current.busy || live.generation !== generation)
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

  // Runs a message or a slash command. Built-ins (see slashCommands.ts) work on
  // session state and never reach the model. Other commands go to the model
  // only if the provider listed them. State is checked again after any await.
  async submit(beeId: string, text: string, images: ImageRef[] = []): Promise<CommandResult | void> {
    const parsed = text.trim().match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/);
    if (!parsed) return this.send(beeId, text, "user", images);
    const bee = this.get(beeId);
    if (bee.busy || bee.compacting) throw new Error("Wait for the current turn before running a command.");
    if (images.length) throw new Error("Send images separately from slash commands.");
    const name = parsed[1];
    const args = parsed[2]?.trim() ?? "";
    const builtin = findCommand(sessionCommands(bee.provider), name);
    if (builtin) return builtinCommands[builtin.name](this.commandContext(bee, name, args));

    if (bee.provider === "codex" && codexCommandLimits[name]) throw new Error(codexCommandLimits[name]);
    if (bee.handoffBrief) throw new Error("Send a message to establish the new provider's context before running a command.");
    const generation = this.live(beeId).generation;
    const commands = await this.listCommands(beeId);
    this.checkReady(bee, generation);
    if (!findCommand(commands, name))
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
    this.sessions.get(beeId)?.runtime?.setModel(model);
  }

  // Changes the reasoning effort and adds a note. A live session applies it
  // from the next turn. Undefined goes back to Hive's Medium default.
  setEffort(beeId: string, effort: string | undefined) {
    const bee = this.get(beeId);
    if (bee.effort === effort) return;
    const text = `Effort set to ${effort ?? DEFAULT_EFFORT}`;
    this.save({ ...bee, effort, blocks: [...bee.blocks, { kind: "note", text }] });
    this.sessions.get(beeId)?.runtime?.setEffort(effort ?? DEFAULT_EFFORT);
  }

  // Changes what the bee may do without asking, and adds a note.
  setAccess(beeId: string, access: Access) {
    const bee = this.get(beeId);
    if (bee.access === access) return;
    const text = `Permissions: ${ACCESS_LABELS[access]}`;
    this.save({ ...bee, access, blocks: [...bee.blocks, { kind: "note", text }] });
    this.sessions.get(beeId)?.runtime?.setAccess(access);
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
    this.sessions.delete(beeId);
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
    const live = this.live(beeId);
    live.manualCompaction = true;
    this.save({
      ...bee,
      busy: true,
      compacting: true,
    });
    try {
      await this.runtimeFor(beeId).compact(instructions);
    } catch (error) {
      live.manualCompaction = false;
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
    const live = this.live(beeId);
    live.interrupted = true;
    live.runtime?.interrupt();
  }

  // Returns the bee's live session, or starts one. A new session resumes
  // the old conversation when the bee has a provider session id.
  private runtimeFor(beeId: string): Runtime {
    const live = this.live(beeId);
    if (live.runtime) return live.runtime;

    const bee = this.get(beeId);
    const runtime: Runtime = this.engines[bee.provider].start({
      cwd: bee.worktree?.path ?? bee.cwd,
      model: bee.model,
      effort: bee.effort ?? DEFAULT_EFFORT,
      access: bee.access,
      resumeId: bee.providerSessionId,
      autoCompactTokens: this.hooks.autoCompactTokens?.(),
      onEvent: (e) => this.handle(beeId, runtime, e),
      askPermission: (request, signal) => this.askPermission(beeId, request, signal),
      extras: withTodoTools(this.hooks.extrasFor?.(bee), bee.provider, {
        read: () => this.get(beeId).todos ?? [],
        update: (change) => this.updateTodos(beeId, change),
      }),
    });
    live.runtime = runtime;
    return runtime;
  }

  // The live side of a bee, made on first use.
  private live(beeId: string): LiveSession {
    let live = this.sessions.get(beeId);
    if (!live) this.sessions.set(beeId, (live = new LiveSession()));
    return live;
  }

  // Throws if the bee got busy, changed provider, or got a new runtime since
  // `bee` and `generation` were read. Used after awaits in slash commands.
  private checkReady(bee: Bee, generation: number): Bee {
    const current = this.get(bee.id);
    if (current.busy || current.compacting || current.provider !== bee.provider || this.live(bee.id).generation !== generation)
      throw new Error("The session changed. Run the command again when it is ready.");
    return current;
  }

  // What a built-in slash command may use. See CommandContext.
  private commandContext(bee: Bee, name: string, args: string): CommandContext {
    const generation = this.live(bee.id).generation;
    const ready = () => this.checkReady(bee, generation);
    return {
      bee, args,
      manager: this,
      engine: this.engines[bee.provider],
      runtime: () => this.runtimeFor(bee.id),
      closeRuntime: () => this.closeRuntime(bee.id),
      save: (changed) => this.save(changed),
      current: () => this.get(bee.id),
      ready,
      note: (text) => {
        const current = ready();
        this.save({ ...current, blocks: [...current.blocks, { kind: "note", text }] });
      },
      noArgs: () => {
        if (args) throw new Error(`/${name} does not accept arguments.`);
      },
    };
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
    if (this.live(beeId).close()) this.hooks.onDraft?.(beeId, "");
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
    const live = this.live(beeId);
    // Ignore events from a session that is no longer the bee's live one.
    if (live.runtime !== runtime) return;
    if (e.type === "text_delta") {
      live.draft = (live.draft ?? "") + e.text;
      this.hooks.onDraft?.(beeId, live.draft);
      return;
    }
    if (e.type === "exited") {
      live.runtime = undefined;
      live.manualCompaction = false;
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
    // A turn the user stopped, or a manual compaction, is not finished work:
    // no title, no learning, no attention inbox entry.
    const stopped = e.type === "turn_done" && live.interrupted;
    if (stopped) live.interrupted = false;
    const finished = e.type === "turn_done" && !stopped && !live.manualCompaction;
    // An error exit while a turn runs means the work did not finish.
    const failed = e.type === "exited" && e.code !== 0 && before.busy && !live.interrupted;
    if (finished) {
      this.learnInBackground(bee);
      this.titleInBackground(bee);
    }
    // The attention inbox shows finished and failed turns until the user views them.
    if (failed || finished) bee = { ...bee, lastTurn: { outcome: failed ? "failed" : "done", at: Date.now() } };
    this.save(bee);
    // The draft is now a saved block, or the turn ended without one.
    if ((e.type === "text" || e.type === "tool_call" || e.type === "turn_done" || e.type === "exited") && live.takeDraft())
      this.hooks.onDraft?.(beeId, "");
    if (e.type === "turn_done") {
      // Manual compaction is maintenance, not completed worker work to report.
      if (!live.manualCompaction) this.hooks.onAttention?.(bee, "turn_done");
      live.manualCompaction = false;
    }
    if (failed) this.hooks.onAttention?.(bee, "failed");
    if (e.type === "turn_done" || e.type === "exited") this.flushReports(beeId);
  }

  // Learns a skill from the finished turn, if auto-learning is on.
  private learnInBackground(bee: Bee) {
    const skills = this.skills;
    if (!skills || !this.hooks.autoLearnSkills?.() || !learningTurn(bee).length) return;
    this.inBackground(bee, "learningJob", "Background skill learning",
      (signal) => learnSkill(this.engines[bee.provider], bee, skills, signal),
      () => ({}),
      (result) => { if (result.skill) this.hooks.onSkillsChanged?.(); });
  }

  // Names a new worker session once it has its first answer.
  private titleInBackground(bee: Bee) {
    if (!bee.autoTitle || bee.role !== "worker" || !bee.blocks.slice(bee.contextStart ?? 0).some((block) => block.kind === "text")) return;
    const generate = this.hooks.generateTitle ?? generateSessionTitle;
    this.inBackground(bee, "titleJob", "Background session title",
      (signal) => generate(this.engines[bee.provider], bee, signal),
      // Skip the rename if the user named it, or the context restarted meanwhile.
      (current, result) => result.title && current.autoTitle && current.contextStart === bee.contextStart
        ? { title: result.title, autoTitle: false }
        : {});
  }

  // Runs one helper model call for a bee, at most one per job kind at a time.
  // Closing the session cancels it. When it ends, its cost is added to the
  // bee along with any changes from `apply`, then `after` runs.
  private inBackground<R extends { usage: Usage; costUsd: number }>(
    bee: Bee,
    job: "titleJob" | "learningJob",
    label: string,
    run: (signal: AbortSignal) => Promise<R>,
    apply: (current: Bee, result: R) => Partial<Bee>,
    after?: (result: R) => void,
  ) {
    const live = this.live(bee.id);
    if (live[job]) return;
    const controller = new AbortController();
    live[job] = controller;
    void run(controller.signal).then((result) => {
      const current = this.bees.get(bee.id);
      if (!current || controller.signal.aborted) return;
      this.save({
        ...current,
        usage: addUsage(current.usage, result.usage),
        costUsd: current.costUsd + result.costUsd,
        ...apply(current, result),
      });
      after?.(result);
    }).catch((err) => {
      if (!controller.signal.aborted) console.error(`${label}:`, err);
    }).finally(() => {
      if (live[job] === controller) live[job] = undefined;
    });
  }

  // Sends the worker reports held back during compaction, as one message.
  private flushReports(beeId: string) {
    const live = this.live(beeId);
    const reports = live.reports;
    live.reports = [];
    if (reports.length) this.send(beeId, reports.join("\n\n"), "report");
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

// Fills fields that older saved bees lack, and clears live state: no turn
// survives a restart, so a tool call still open was cut off.
function restore(saved: Bee): Bee {
  return {
    ...saved,
    autoTitle: saved.autoTitle ?? (saved.role !== "queen" && (saved.title === NEW_TITLE || saved.title === titleFrom(saved.blocks.find((block) => block.kind === "user")?.text ?? ""))),
    role: saved.role ?? "worker", // bees saved before roles existed are workers
    startedBy: saved.startedBy ?? "user",
    archived: saved.archived ?? false,
    access: saved.access ?? "edits", // what every bee had before access could change
    createdAt: saved.createdAt ?? Date.now(),
    updatedAt: saved.updatedAt ?? Date.now(),
    busy: false,
    compacting: false,
    permissionRequests: [],
    blocks: closeTools(saved.blocks),
  };
}

// The title a bee has until its first message names it.
const NEW_TITLE = "New session";

// A short one-line title from a message: the first line, cut at 50 characters.
function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0];
  return line.length > 50 ? `${line.slice(0, 50)}...` : line;
}
