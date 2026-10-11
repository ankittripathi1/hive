import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkillCatalog } from "./skillCatalog";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), "hive-catalog-")); dirs.push(dir);
  return dir;
}
function skill(root: string, dir: string, text: string) {
  mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, dir, "SKILL.md"), text);
}

test("lists skills from the user folders, On by default, one entry per name", () => {
  const claude = folder(), agents = folder();
  skill(claude, "tdd", "---\nname: tdd\ndescription: Test-driven development.\n---\nBody");
  skill(agents, "tdd", "---\nname: tdd\ndescription: Another copy.\n---\nBody");
  skill(agents, "grilling", "---\nname: grilling\ndescription: \"Grill the user: one question at a time.\"\n---\nBody");
  mkdirSync(join(agents, "not-a-skill"));
  const catalog = new SkillCatalog([claude, agents], () => ({}));

  expect(catalog.list([]).map((s) => [s.name, s.description, s.state, s.source])).toEqual([
    ["grilling", "Grill the user: one question at a time.", "on", agents],
    ["tdd", "Test-driven development.", "on", claude],
  ]);
});

test("a session gets every skill until the user turns one off, then only the On skills", () => {
  const user = folder();
  for (const name of ["tdd", "grilling", "to-spec"]) skill(user, name, `---\nname: ${name}\ndescription: ${name}\n---\n`);
  const states: Record<string, "on" | "manual" | "off"> = {};
  const catalog = new SkillCatalog([user], () => states);

  expect(catalog.plan("/project").on).toBe("all");

  states.tdd = "off";
  states["to-spec"] = "manual";
  expect(catalog.list([]).find((s) => s.name === "tdd")?.state).toBe("off");
  expect(catalog.plan("/project").on).toEqual(["grilling"]);

  states.grilling = "off";
  expect(catalog.plan("/project").on).toEqual([]);
});

test("a project's own skills reach only that project's sessions, and win a name clash", () => {
  const user = folder(), app = folder(), other = folder();
  skill(user, "tdd", "---\nname: tdd\ndescription: User copy.\n---\n");
  skill(join(app, ".claude", "skills"), "tdd", "---\nname: tdd\ndescription: Project copy.\n---\n");
  skill(join(app, ".agents", "skills"), "release", "---\nname: release\ndescription: Ship it.\n---\n");
  const catalog = new SkillCatalog([user], () => ({ tdd: "off" }));

  expect(catalog.list([app]).map((s) => [s.name, s.description])).toEqual([["release", "Ship it."], ["tdd", "Project copy."]]);
  expect(catalog.plan(app).on).toEqual(["release"]);
  expect(catalog.plan(other).on).toEqual([]);
});

test("a skill whose SKILL.md can't be read shows an error and keeps its state", () => {
  const user = folder();
  skill(user, "good", "---\nname: good\ndescription: Fine.\n---\n");
  mkdirSync(join(user, "broken", "SKILL.md"), { recursive: true }); // a folder, so reading it fails
  const catalog = new SkillCatalog([user], () => ({ broken: "off" }));

  const broken = catalog.list([]).find((s) => s.name === "broken");
  expect(broken?.error).toBeString();
  expect(broken?.state).toBe("off");
  expect(catalog.plan("/project").on).toEqual(["good"]);
});
