import { basename } from "node:path";
import { emptyUsage, type Bee, type ProviderId } from "../shared/bee";
import { applyEvent } from "./applyEvent";
import type { Engine, EngineEvent, Runtime } from "./engines/types";

// Owns every bee. A bee is a record; a runtime is the live session behind it.
// A runtime can end or crash. The bee and its transcript stay.
export class BeeManager {
  private bees = new Map<string, Bee>();
  private runtimes = new Map<string, Runtime>();

  constructor(
    private engines: Record<ProviderId, Engine>,
    private onChange: (bee: Bee) => void,
  ) {}

  list(): Bee[] {
    return [...this.bees.values()];
  }

  create(cwd: string, provider: ProviderId, model: string): Bee {
    const bee: Bee = {
      id: crypto.randomUUID(),
      title: basename(cwd),
      cwd,
      provider,
      model,
      blocks: [],
      busy: false,
      usage: emptyUsage,
      costUsd: 0,
    };
    this.save(bee);
    return bee;
  }

  // Adds the user's message to the transcript and sends it. Mid-turn this
  // steers the bee, since Claude Code reads it right away.
  send(beeId: string, text: string) {
    const bee = this.get(beeId);
    this.save({ ...bee, busy: true, blocks: [...bee.blocks, { kind: "user", text }] });
    this.runtimeFor(beeId).send(text);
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
      cwd: bee.cwd,
      model: bee.model,
      resumeId: bee.providerSessionId,
      onEvent: (e) => this.handle(beeId, runtime, e),
    });
    this.runtimes.set(beeId, runtime);
    return runtime;
  }

  private handle(beeId: string, runtime: Runtime, e: EngineEvent) {
    // Ignore events from a session that is no longer the bee's live one.
    if (this.runtimes.get(beeId) !== runtime) return;
    if (e.type === "exited") this.runtimes.delete(beeId);
    this.save(applyEvent(this.get(beeId), e));
  }

  private get(beeId: string): Bee {
    const bee = this.bees.get(beeId);
    if (!bee) throw new Error(`No bee with id ${beeId}`);
    return bee;
  }

  private save(bee: Bee) {
    this.bees.set(bee.id, bee);
    this.onChange(bee);
  }
}
