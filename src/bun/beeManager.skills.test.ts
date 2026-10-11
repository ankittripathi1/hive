import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BeeManager } from "./beeManager";
import { BeeStore } from "./beeStore";
import type { Engine, Runtime, StartOptions } from "./engines/types";
import type { CatalogSkill, SkillState } from "../shared/skills";

// A bee on a fake engine whose native menu has three skills. `states` sets
// what the Skills page says about each one; a test can change it later.
// `starts` records each session the engine started.
function fixture(states: Record<string, SkillState>) {
  const sent: string[] = [];
  const starts: StartOptions[] = [];
  const dir = mkdtempSync(join(tmpdir(), "hive-skills-"));
  const skill = (name: string): CatalogSkill => {
    const path = join(dir, `${name}.md`);
    writeFileSync(path, `---\nname: ${name}\n---\nSteps for ${name}.\n`);
    return { name, description: `About ${name}`, source: dir, path, state: states[name] ?? "on" };
  };
  const catalog = () => ["kept", "manual-one", "hidden"].map(skill);
  const runtime: Runtime = {
    compact: async () => {}, refreshContext: async () => {},
    listCommands: async () => ["kept", "hidden"].map((name) => ({ name, description: `About ${name}`, kind: "skill" as const })),
    send: (text) => { sent.push(text); }, setModel: () => {}, setEffort: () => {},
    setAccess: () => {}, interrupt: () => {}, close: () => {},
  };
  const engine: Engine = {
    id: "claude", name: "claude",
    listModels: async () => [],
    start: (options) => { starts.push(options); return { ...runtime }; },
  };
  const manager = new BeeManager({ claude: engine, codex: engine, ollama: engine, opencode: engine }, new BeeStore(":memory:"), {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
    catalogSkills: catalog,
    extrasFor: () => ({ skills: catalog().filter((s) => s.state === "on").map((s) => s.name) }),
  });
  const bee = manager.create("/private/tmp", "claude", "test-model");
  return { manager, bee, sent, starts, states };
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

test("a skill change restarts an open Claude session with its resume id before the next message", async () => {
  const f = fixture({});
  const finishTurn = () => f.starts.at(-1)!.onEvent({ type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  await f.manager.submit(f.bee.id, "first");
  f.starts[0]!.onEvent({ type: "started", sessionId: "s1", model: "test-model" });
  finishTurn();

  await f.manager.submit(f.bee.id, "no change");
  finishTurn();
  expect(f.starts).toHaveLength(1);

  f.states.hidden = "off";
  await f.manager.submit(f.bee.id, "after the change");
  expect(f.starts).toHaveLength(2);
  expect(f.starts[1]).toMatchObject({ resumeId: "s1", extras: { skills: ["kept", "manual-one"] } });
  expect(f.sent.at(-1)).toBe("after the change");
});

test("a skill change waits for the running turn to finish", async () => {
  const f = fixture({});
  await f.manager.submit(f.bee.id, "first");
  f.starts[0]!.onEvent({ type: "started", sessionId: "s1", model: "test-model" });

  f.states.hidden = "off";
  await f.manager.submit(f.bee.id, "steer mid-turn");
  expect(f.starts).toHaveLength(1);

  f.starts[0]!.onEvent({ type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  await f.manager.submit(f.bee.id, "next");
  expect(f.starts).toHaveLength(2);
});
