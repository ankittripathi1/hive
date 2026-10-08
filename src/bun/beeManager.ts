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
} from "../shared/bee";
import { applyEvent } from "./applyEvent";
import type { BeeStore } from "./beeStore";
import type { Engine, EngineEvent, Runtime, SessionExtras } from "./engines/types";
import { createWorktree, mergeWorktree, removeWorktree } from "./git";
import { handoffBrief } from "./handoff";

type Hooks = {
  onBee: (bee: Bee) => void; // a bee changed
  onBeeDeleted: (beeId: string) => void; // a bee was deleted
  onLimits: (limits: PlanLimits) => void; // a provider reported new plan use
  // A bee finished a turn, or started waiting for a permission answer.
  onAttention?: (bee: Bee, reason: "turn_done" | "permission") => void;
  // Extra setup for a bee's session, like the Queen's tools. Asked each time a session starts.
  extrasFor?: (bee: Bee) => SessionExtras | undefined;
  // Answers a permission request without asking the user, or returns
  // undefined to ask. The Queen uses it to read any project freely.
  autoAnswer?: (bee: Bee, request: PermissionRequest) => PermissionAnswer | undefined;
};

type CreateOptions = {
  role?: Bee["role"];
  startedBy?: Bee["startedBy"];
  title?: string;
  effort?: string; // unset: the model's default
  access?: Access; // default "edits"
  worktree?: boolean; // work on a new branch in its own folder, not in cwd
};

// Owns every bee. A bee is a record; a runtime is the live session behind it.
// A runtime can end or crash. The bee and its transcript stay, saved in the store.
export class BeeManager {
  private bees = new Map<string, Bee>();
  private runtimes = new Map<string, Runtime>();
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
  ) {
    for (const saved of store.loadAll()) {
      // Bees saved before roles existed are workers started by the user.
      const bee: Bee = {
        ...saved,
        role: saved.role ?? "worker",
        startedBy: saved.startedBy ?? "user",
        archived: saved.archived ?? false,
        access: saved.access ?? "edits", // what every bee had before access could change
        createdAt: saved.createdAt ?? Date.now(),
        updatedAt: saved.updatedAt ?? Date.now(),
      };
      this.bees.set(bee.id, { ...bee, busy: false, permissionRequests: [] });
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

  find(beeId: string): Bee | undefined {
    return this.bees.get(beeId);
  }

  create(cwd: string, provider: ProviderId, model: string, opts: CreateOptions = {}): Bee {
    const bee: Bee = {
      id: crypto.randomUUID(),
      role: opts.role ?? "worker",
      startedBy: opts.startedBy ?? "user",
      title: opts.title ?? NEW_TITLE,
      cwd,
      provider,
      model,
      effort: opts.effort,
      access: opts.access ?? "edits",
      blocks: [],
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
        bee.blocks.push({ kind: "note", text: `${(err as Error).message} Working in the main folder instead.` });
      }
    }
    this.save(bee);
    return bee;
  }

  // Turns a Claude Code session from disk into a bee, with its transcript.
  // The session isn't started; the bee's next message resumes it.
  importSession(cwd: string, sessionId: string, title: string, blocks: Block[], model: string, access: Access): Bee {
    const existing = this.list().find((b) => b.providerSessionId === sessionId);
    if (existing) return existing;
    const bee = this.create(cwd, "claude", model, { title, access });
    const imported = { ...bee, providerSessionId: sessionId, blocks };
    this.save(imported);
    return imported;
  }

  // Adds a message to the transcript and sends it. Mid-turn this steers the
  // bee, since Claude Code reads it right away. A "report" is Hive itself
  // writing to an agent (a report to the Queen, or a request to a bee); it
  // shows differently and is marked "[Hive]" for the model.
  // The first user message also becomes the title, so the sidebar shows what
  // each bee is for.
  send(beeId: string, text: string, kind: "user" | "report" = "user", images: ImageRef[] = []) {
    const bee = this.get(beeId);
    const title = bee.title === NEW_TITLE && kind === "user" ? titleFrom(text || "Image") : bee.title;
    // After a provider switch, the first message also carries the handoff brief.
    const message = kind === "report" ? `[Hive] ${text}` : text;
    const withBrief = bee.handoffBrief ? `${bee.handoffBrief}\n\n---\n\n${message}` : message;
    // A message to an archived bee brings it back to the list.
    const block: Block = kind === "user" && images.length ? { kind, text, images } : { kind, text };
    this.save({ ...bee, title, busy: true, archived: false, handoffBrief: undefined, blocks: [...bee.blocks, block] });
    this.runtimeFor(beeId).send(withBrief, images);
  }

  // Changes the model and adds a "Switched to ..." note. A live session
  // switches in place and keeps its conversation. If there's no live
  // session, the next send starts one on the new model.
  setModel(beeId: string, model: string) {
    const bee = this.get(beeId);
    if (bee.model === model) return;
    this.save({ ...bee, model, blocks: [...bee.blocks, { kind: "note", text: `Switched to ${model}` }] });
    this.runtimes.get(beeId)?.setModel(model);
  }

  // Changes the reasoning effort and adds a note. A live session applies it
  // from the next turn. Undefined goes back to the model's default.
  setEffort(beeId: string, effort: string | undefined) {
    const bee = this.get(beeId);
    if (bee.effort === effort) return;
    const text = effort ? `Effort set to ${effort}` : "Effort back to the model's default";
    this.save({ ...bee, effort, blocks: [...bee.blocks, { kind: "note", text }] });
    this.runtimes.get(beeId)?.setEffort(effort);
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
      effort: undefined, // effort levels differ between providers
      providerSessionId: undefined,
      handoffBrief: handoffBrief(bee, from),
      blocks: [
        ...bee.blocks,
        { kind: "note", text: `Switched from ${from} to ${to}. Your next message carries a short summary of this chat.` },
      ],
    });
  }

  // Merges a bee's branch into the branch it started from, in the project's
  // main folder. On success the session closes, the worktree and branch are
  // deleted, and the bee is archived with its transcript. If the bee must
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
      const text = `${result.summary} The worktree was removed and this bee is archived.`;
      this.save({ ...bee, worktree: undefined, archived: true, blocks: [...bee.blocks, { kind: "note", text }] });
      return text;
    }

    this.save({ ...bee, blocks: [...bee.blocks, { kind: "note", text: `Merge stopped: ${result.message}` }] });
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
    this.save({ ...this.get(beeId), busy: false, archived: true });
  }

  // Brings an archived bee back to the lists. Its next message resumes it.
  unarchive(beeId: string) {
    this.save({ ...this.get(beeId), archived: false });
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

  // Stops the current turn. The session stays, so you can keep talking.
  interrupt(beeId: string) {
    this.runtimes.get(beeId)?.interrupt();
  }

  // Returns the bee's live session, or starts one. A new session resumes
  // the old conversation when the bee has a provider session id.
  private runtimeFor(beeId: string): Runtime {
    const live = this.runtimes.get(beeId);
    if (live) return live;

    const bee = this.get(beeId);
    const runtime: Runtime = this.engines[bee.provider].start({
      cwd: bee.worktree?.path ?? bee.cwd,
      model: bee.model,
      effort: bee.effort,
      access: bee.access,
      resumeId: bee.providerSessionId,
      onEvent: (e) => this.handle(beeId, runtime, e),
      askPermission: (request, signal) => this.askPermission(beeId, request, signal),
      extras: this.hooks.extrasFor?.(bee),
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
      signal.addEventListener("abort", () => this.answerPermission(beeId, request.id, "deny"), { once: true });
    });
  }

  private setLimits(limits: PlanLimits) {
    this.limits.set(limits.provider, limits);
    this.hooks.onLimits(limits);
  }

  // Ends the bee's live session, if it has one.
  private closeRuntime(beeId: string) {
    this.runtimes.get(beeId)?.close();
    this.runtimes.delete(beeId);
  }

  private dropRequest(beeId: string, requestId: string) {
    const bee = this.bees.get(beeId);
    if (!bee || !bee.permissionRequests.some((r) => r.id === requestId)) return;
    this.save({ ...bee, permissionRequests: bee.permissionRequests.filter((r) => r.id !== requestId) });
  }

  private handle(beeId: string, runtime: Runtime, e: EngineEvent) {
    // Ignore events from a session that is no longer the bee's live one.
    if (this.runtimes.get(beeId) !== runtime) return;
    if (e.type === "exited") this.runtimes.delete(beeId);
    if (e.type === "limits") {
      // A turn's report has the use but no reset times, so keep the known ones.
      const provider = this.get(beeId).provider;
      this.setLimits({ ...this.limits.get(provider), provider, fiveHour: e.fiveHour, sevenDay: e.sevenDay });
      return;
    }
    const bee = applyEvent(this.get(beeId), e);
    this.save(bee);
    if (e.type === "turn_done") this.hooks.onAttention?.(bee, "turn_done");
  }

  private get(beeId: string): Bee {
    const bee = this.bees.get(beeId);
    if (!bee) throw new Error(`No bee with id ${beeId}`);
    return bee;
  }

  // Stores a changed bee, stamps the time, and tells the UI.
  private save(changed: Bee) {
    const bee = { ...changed, updatedAt: Date.now() };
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
