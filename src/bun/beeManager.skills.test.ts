import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BeeManager } from "./beeManager";
import { BeeStore } from "./beeStore";
import type { Engine, Runtime } from "./engines/types";
import type { CatalogSkill, SkillState } from "../shared/skills";

// A bee on a fake engine whose native menu has three skills. `states` sets
// what the Skills page says about each one.
function fixture(states: Record<string, SkillState>) {
  const sent: string[] = [];
  const dir = mkdtempSync(join(tmpdir(), "hive-skills-"));
  const skill = (name: string): CatalogSkill => {
    const path = join(dir, `${name}.md`);
    writeFileSync(path, `---\nname: ${name}\n---\nSteps for ${name}.\n`);
    return { name, description: `About ${name}`, source: dir, path, state: states[name] ?? "on" };
  };
  const catalog = ["kept", "manual-one", "hidden"].map(skill);
  const runtime: Runtime = {
    compact: async () => {}, refreshContext: async () => {},
    listCommands: async () => ["kept", "hidden"].map((name) => ({ name, description: `About ${name}`, kind: "skill" as const })),
    send: (text) => { sent.push(text); }, setModel: () => {}, setEffort: () => {},
    setAccess: () => {}, interrupt: () => {}, close: () => {},
  };
  const engine: Engine = {
    id: "claude", name: "claude",
    listModels: async () => [],
    start: () => ({ ...runtime }),
  };
  const manager = new BeeManager({ claude: engine, codex: engine, ollama: engine, opencode: engine }, new BeeStore(":memory:"), {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
    catalogSkills: () => catalog,
  });
  const bee = manager.create("/private/tmp", "claude", "test-model");
  return { manager, bee, sent };
}

test("the menu hides Off skills and tags Manual skills", async () => {
  const f = fixture({ "manual-one": "manual", hidden: "off" });
  const skills = (await f.manager.listCommands(f.bee.id)).filter((c) => c.kind === "skill");
  expect(skills).toEqual([
    { name: "kept", description: "About kept", kind: "skill" },
    { name: "manual-one", description: "About manual-one", kind: "skill", manual: true },
  ]);
});

test("calling a Manual skill sends its SKILL.md text with the task", async () => {
  const f = fixture({ "manual-one": "manual" });
  await f.manager.submit(f.bee.id, "/manual-one fix the login page");
  expect(f.sent).toEqual(["---\nname: manual-one\n---\nSteps for manual-one.\n\n[Current request]\n\nfix the login page"]);
  expect(f.manager.find(f.bee.id)!.blocks.at(-1)).toMatchObject({ kind: "user", text: "/manual-one fix the login page" });
});

test("an Off skill is rejected and an On skill goes to the agent as typed", async () => {
  const f = fixture({ hidden: "off" });
  await expect(f.manager.submit(f.bee.id, "/hidden task")).rejects.toThrow("Settings > Skills");
  await f.manager.submit(f.bee.id, "/kept task");
  expect(f.sent).toEqual(["/kept task"]);
});
