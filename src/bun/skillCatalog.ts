import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CatalogSkill, SkillState } from "../shared/skills";

// Finds the skills in the user's skill folders and gives each one its state.
// The files are only read, never changed, so the CLIs outside Hive keep
// working as before. `states` holds only the user's own choices; a skill
// that isn't in it is On.
export class SkillCatalog {
  constructor(private userFolders: string[], private states: () => Record<string, SkillState>) {}

  // Every skill in the user folders and the given project folders, by name.
  // When two folders have a skill with the same name, the first one wins:
  // project folders come before user folders.
  list(projects: string[]): CatalogSkill[] {
    const states = this.states();
    const byName = new Map<string, CatalogSkill>();
    for (const root of [...projects.flatMap(projectFolders), ...this.userFolders]) {
      for (const skill of readFolder(root)) {
        if (!byName.has(skill.name)) byName.set(skill.name, { ...skill, state: states[skill.name] ?? "on" });
      }
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // The skills a session in `cwd` may see. "all" while every skill there is
  // On, so a session works as before until the user turns a skill off.
  // After that it's the On names only. Skills Hive can't find yet (plugin
  // and built-in skills) are not in the list, so they are hidden too.
  plan(cwd: string): SessionSkills {
    const skills = this.list([cwd]);
    if (skills.every((s) => s.state === "on")) return { on: "all" };
    return { on: skills.filter((s) => s.state === "on").map((s) => s.name) };
  }
}

export type SessionSkills = { on: "all" | string[] };

// The skill folders inside a project.
function projectFolders(project: string): string[] {
  return [join(project, ".claude", "skills"), join(project, ".agents", "skills")];
}

// The skills in one folder: each subfolder (or link) with a SKILL.md.
function readFolder(root: string): Omit<CatalogSkill, "state">[] {
  if (!existsSync(root)) return [];
  const skills: Omit<CatalogSkill, "state">[] = [];
  for (const dir of readdirSync(root)) {
    const path = join(root, dir, "SKILL.md");
    if (!existsSync(path)) continue;
    try {
      const meta = frontMatter(readFileSync(path, "utf8"));
      skills.push({ name: meta.name || dir, description: meta.description ?? "", source: root, path });
    } catch (err) {
      skills.push({ name: dir, description: "", source: root, path, error: `Can't read SKILL.md: ${(err as Error).message}` });
    }
  }
  return skills;
}

// The simple `key: value` lines of a SKILL.md front matter block.
function frontMatter(text: string): Record<string, string> {
  const block = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const fields: Record<string, string> = {};
  for (const line of block.split("\n")) {
    const match = line.match(/^([\w-]+):\s*(.*)$/);
    if (match) fields[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return fields;
}
