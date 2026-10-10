import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkillStore } from "./skills";
import { learningTurn, learnSkill } from "./skillLearning";
import type { Bee } from "../shared/bee";
import type { Engine, StartOptions } from "./engines/types";

const roots: string[] = [];
afterEach(() => { for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true }); });
const proposal = { name: "startup-check", description: "Check startup failures", tags: ["startup"], scope: "project", content: "## When to use\nStartup failures.\n\n## Procedure\nRead logs before changing configuration.\n\n## Pitfalls\nPreserve the running server.\n\n## Verification\nCheck startup completes." };
function fixture(answer: unknown) {
  const root = mkdtempSync(join(tmpdir(), "hive-learning-test-")); roots.push(root);
  const store = new SkillStore(root);
  const bee = { id: "source-bee", role: "worker", cwd: "/project/a", provider: "codex", model: "local-model", blocks: [
    { kind: "user", text: "Fix startup" },
    { kind: "tool", id: "edit", name: "apply_patch", input: {}, output: "applied", isError: false },
    { kind: "tool", id: "failed", name: "shell", input: {}, output: "failed", isError: true },
    { kind: "tool", id: "check", name: "shell", input: {}, output: "startup passed", isError: false },
    { kind: "text", text: "Fixed and verified." },
  ] } as Bee;
  let start: StartOptions | undefined;
  let closed = false;
  const deleted: string[] = [];
  const engine: Engine = { id: "codex", name: "codex", listModels: async () => [], start: (opts) => {
    start = opts;
    return { compact: async () => {}, refreshContext: async () => {}, setModel: () => {}, setEffort: () => {}, setAccess: () => {}, interrupt: () => {}, close: () => { closed = true; },
      send: () => {
        opts.onEvent({ type: "started", sessionId: "reflection", model: "local-model" });
        opts.onEvent({ type: "text", text: typeof answer === "string" ? answer : JSON.stringify(answer) });
        opts.onEvent({ type: "turn_done", usage: { input: 20, output: 10, cacheRead: 0, cacheWrite: 0 }, costUsd: 0.01 });
      },
    };
  }, deleteSession: async (id) => { deleted.push(id); } };
  return { store, bee, engine, deleted, get start() { return start; }, get closed() { return closed; } };
}

test("reflection enables skills with cited evidence and cleans up its isolated session", async () => {
  const f = fixture({ skill: proposal, evidenceToolIds: ["check"] });
  const result = await learnSkill(f.engine, f.bee, f.store, new AbortController().signal);
  expect(result.skill?.status).toBe("approved");
  expect(result.skill?.source.model).toBe("local-model");
  expect(result.skill?.source.evidence).toEqual([{ name: "shell", output: "startup passed" }]);
  expect(f.closed).toBe(true);
  expect(f.start!.ephemeral).toBe(true);
  expect(f.deleted).toEqual(["reflection"]);
  expect(existsSync(f.start!.cwd)).toBe(false);
});

test("failed, nonexistent, and missing evidence cannot activate a skill", async () => {
  for (const ids of [["failed"], ["invented"], []]) {
    const f = fixture({ skill: proposal, evidenceToolIds: ids });
    const result = await learnSkill(f.engine, f.bee, f.store, new AbortController().signal);
    expect(result.skill).toBeUndefined();
    expect(f.store.list()).toEqual([]);
  }
});

test("null and malformed reflections preserve usage accounting without saving a skill", async () => {
  for (const answer of [{ skill: null, evidenceToolIds: [] }, "not valid JSON"]) {
    const f = fixture(answer);
    const result = await learnSkill(f.engine, f.bee, f.store, new AbortController().signal);
    expect(result.skill).toBeUndefined();
    expect(result.costUsd).toBe(0.01);
    expect(result.usage.input).toBe(20);
  }
});

test("routine responses, cleared context and cancelled learning do not start a model", async () => {
  const f = fixture({ skill: proposal, evidenceToolIds: ["check"] });
  expect(learningTurn({ ...f.bee, blocks: [{ kind: "user", text: "Hello" }, { kind: "text", text: "Hi" }] })).toEqual([]);
  expect(learningTurn({ ...f.bee, contextStart: f.bee.blocks.length })).toEqual([]);
  const controller = new AbortController(); controller.abort();
  await learnSkill(f.engine, f.bee, f.store, controller.signal);
  expect(f.start).toBeUndefined();
});

test("manual edits and disabled procedures survive automatic refinement", async () => {
  const f = fixture({ skill: proposal, evidenceToolIds: ["check"] });
  const first = (await learnSkill(f.engine, f.bee, f.store, new AbortController().signal)).skill!;
  f.store.update(first.id, { name: first.name, description: first.description, tags: first.tags, content: first.content.replace("Read logs", "Read application logs"), status: "approved" });
  await learnSkill(f.engine, f.bee, f.store, new AbortController().signal);
  expect(f.store.list()).toHaveLength(1);
  expect(f.store.get(f.bee.cwd, first.id).content).toContain("Read application logs");
  const edited = f.store.get(f.bee.cwd, first.id);
  f.store.update(first.id, { name: edited.name, description: edited.description, tags: edited.tags, content: edited.content, status: "retired" });
  await learnSkill(f.engine, f.bee, f.store, new AbortController().signal);
  expect(f.store.relevant(f.bee.cwd, "startup")).toEqual([]);
});
