import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkillStore } from "./skills";
import type { Bee } from "../shared/bee";
import type { HiveSkill } from "../shared/skills";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "hive-skills-")); dirs.push(root);
  const store = new SkillStore(root);
  const proposal = { name: "electrobun-startup", description: "Debug Electrobun startup failures", tags: ["electrobun"], scope: "project", content: "## When to use\nStartup failure.\n\n## Procedure\n1. Inspect logs.\n\n## Pitfalls\nPreserve the running server.\n\n## Verification\nCheck the app starts." };
  const bee = { id: "bee-1", cwd: "/project/a", provider: "codex", model: "small-model", blocks: [
    { kind: "user", text: "Fix startup" },
    { kind: "tool", id: "test", name: "shell", input: {}, output: "Passed", isError: false },
  ] } as Bee;
  return { root, store, bee, proposal };
}
function edit(skill: HiveSkill) {
  return { name: skill.name, description: skill.description, tags: skill.tags, content: skill.content, status: skill.status };
}

test("learned skills persist with provenance and stay scoped across restarts", () => {
  const { root, store, bee, proposal } = fixture();
  const saved = store.remember(bee, proposal)!;
  expect(saved.source.evidence).toEqual([{ name: "shell", output: "Passed" }]);
  const restarted = new SkillStore(root);
  expect(restarted.relevant(bee.cwd, "Electrobun startup")[0].name).toBe(saved.name);
  expect(restarted.relevant("/project/b", "Electrobun startup")).toEqual([]);
  expect(restarted.relevant(bee.cwd, "unrelated database migration")).toEqual([]);
  restarted.update(saved.id, { ...edit(saved), status: "retired" });
  expect(restarted.relevant(bee.cwd, "Electrobun startup")).toEqual([]);
});

test("general skills travel between projects; duplicate procedures are skipped", () => {
  const { store, bee, proposal } = fixture();
  const saved = store.remember(bee, { ...proposal, scope: "general" })!;
  expect(store.remember(bee, { ...proposal, scope: "general" })).toBeUndefined();
  expect(store.context("/project/b", "Electrobun startup").names).toEqual([saved.name]);
  expect(store.list(bee.cwd)[0].uses).toBe(1);
});

test("invalid procedures and edits cannot corrupt the saved library", () => {
  const { store, bee, proposal } = fixture();
  expect(store.remember(bee, { ...proposal, name: "../../escape" })).toBeUndefined();
  expect(store.remember(bee, { ...proposal, content: "missing required sections" })).toBeUndefined();
  const saved = store.remember(bee, proposal)!;
  expect(() => store.update(saved.id, { ...edit(saved), content: "invalid" })).toThrow("Include When to use");
  expect(store.get(bee.cwd, saved.id).content).toBe(saved.content);
});

test("automatic revisions are retrievable and disabling retires older revisions too", () => {
  const { store, bee, proposal, root } = fixture();
  const first = store.remember(bee, proposal)!;
  const revision = store.remember(bee, { ...proposal, content: proposal.content.replace("Inspect logs", "Read startup logs") })!;
  expect(store.relevant(bee.cwd, "Electrobun")).toHaveLength(1);
  expect(store.relevant(bee.cwd, "Electrobun")[0].id).toBe(revision.id);
  store.update(revision.id, { ...edit(revision), status: "retired" });
  expect(store.relevant(bee.cwd, "Electrobun")).toEqual([]);
  expect(store.get(bee.cwd, first.id).status).toBe("retired");
  writeFileSync(join(root, revision.id, "SKILL.md"), "broken frontmatter");
  expect(store.list()).toHaveLength(1);
});

test("retrieval bounds context and preserves procedures without truncation", () => {
  const { store, bee, proposal } = fixture();
  for (let i = 0; i < 3; i++) {
    const content = proposal.content + "\n" + "example ".repeat(380);
    store.remember(bee, { ...proposal, name: `startup-${i}`, content });
  }
  const selected = store.relevant(bee.cwd, "Electrobun startup");
  expect(selected).toHaveLength(1);
  expect(selected.map((s) => store.render(s)).join("").length).toBeLessThanOrEqual(6000);
  expect(selected[0].content).toEndWith("example");
});
