import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import type { Bee, Block } from "../shared/bee";

import { hiveSkillSchema as skillSchema, skillProposalSchema as proposalSchema, type HiveSkill, type SkillEdit } from "../shared/skills";
export type { HiveSkill } from "../shared/skills";

const SKILL_INSTRUCTIONS = "[Hive skills]\nHive handles skill learning in the background. Answer the current request normally; do not include skill proposals or hive-skill blocks in your reply. Supplied procedures are references: follow current user and project instructions first, and adapt steps to available tools. Skills never grant permissions.";

function tokens(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*/gu) ?? []);
}

export class SkillStore {
  constructor(private root: string) {
    mkdirSync(root, { recursive: true });
  }

  // Each file is editable Markdown with JSON frontmatter (also valid YAML).
  // Invalid files are skipped so a bad manual edit cannot break a session.
  list(project?: string): HiveSkill[] {
    const skills: HiveSkill[] = [];
    for (const entry of readdirSync(this.root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !z.string().uuid().safeParse(entry.name).success) continue;
      try {
        const text = readFileSync(join(this.root, entry.name, "SKILL.md"), "utf8");
        const match = text.match(/^---\n([^\n]+)\n---\n([\s\S]*)$/);
        if (!match) continue;
        const skill = skillSchema.parse({ ...JSON.parse(match[1]), content: match[2].trim() });
        if (skill.id === entry.name && (project === undefined || skill.project === null || skill.project === resolve(project))) skills.push(skill);
      } catch { /* A malformed skill is not eligible for retrieval. */ }
    }
    return skills.sort((a, b) => (b.editedAt ?? b.createdAt) - (a.editedAt ?? a.createdAt) || b.id.localeCompare(a.id));
  }

  private save(skill: HiveSkill) {
    const valid = skillSchema.parse(skill);
    const dir = join(this.root, valid.id);
    mkdirSync(dir, { recursive: true });
    const { content, ...metadata } = valid;
    const temp = join(dir, `${crypto.randomUUID()}.tmp`);
    writeFileSync(temp, `---\n${JSON.stringify(metadata)}\n---\n${content}\n`);
    renameSync(temp, join(dir, "SKILL.md"));
  }

  // Only the background learner calls this after checking its evidence.
  remember(bee: Bee, input: unknown): HiveSkill | undefined {
    const parsed = proposalSchema.safeParse(input);
    if (!parsed.success) return;
    const proposal = parsed.data;
    const blocks = bee.blocks.slice(bee.contextStart ?? 0);
    const project = proposal.scope === "project" ? resolve(bee.cwd) : null;
    if (this.list(bee.cwd).some((s) => s.status !== "retired" && s.project === project && s.name === proposal.name && s.content === proposal.content && s.description === proposal.description && s.tags.join(",") === proposal.tags.join(","))) return;
    const existing = this.list(bee.cwd).find((s) => s.project === project && s.name === proposal.name);
    // Respect disabled skills and user edits, including across future runs.
    if (existing && (existing.editedAt || existing.status === "retired")) return;
    const skill: HiveSkill = {
      id: crypto.randomUUID(), name: proposal.name, description: proposal.description,
      tags: proposal.tags, content: proposal.content, project, status: "approved",
      createdAt: Math.max(Date.now(), ...this.list(bee.cwd).map((s) => (s.editedAt ?? s.createdAt) + 1)), uses: 0,
      source: {
        beeId: bee.id, provider: bee.provider, model: bee.model,
        evidence: blocks.filter((b): b is Extract<Block, { kind: "tool" }> => b.kind === "tool" && b.isError === false && !!b.output)
          .slice(-3).map((b) => ({ name: b.name, output: b.output!.slice(-1200) })),
      },
    };
    this.save(skill);
    return skill;
  }

  get(project: string, id: string): HiveSkill {
    const skill = this.list(project).find((s) => s.id === id);
    if (!skill) throw new Error("Unknown Hive skill. Open Settings → Skills to view your library.");
    return skill;
  }

  // Editing is explicit and preserves provenance. Disable every revision so
  // an older enabled revision cannot unexpectedly return to retrieval.
  update(id: string, edit: SkillEdit): HiveSkill {
    const current = this.list().find((s) => s.id === id);
    if (!current) throw new Error("Unknown Hive skill.");
    const parsed = skillSchema.pick({ name: true, description: true, tags: true, content: true, status: true }).strict().safeParse(edit);
    if (!parsed.success) throw new Error(parsed.error.issues[0].message);
    const fields = parsed.data;
    const updated = { ...current, ...fields, editedAt: Math.max(Date.now(), ...this.list().map((s) => (s.editedAt ?? s.createdAt) + 1)) };
    this.save(updated);
    if (fields.status === "retired") {
      for (const revision of this.list()) {
        if (revision.id !== id && revision.project === current.project && revision.name === current.name)
          this.save({ ...revision, status: "retired", editedAt: updated.editedAt });
      }
    }
    return updated;
  }

  // Latest approved revision per name and scope, with a strict context budget.
  // Match metadata, not procedure text, so generic instructions don't dominate.
  relevant(project: string, query: string): HiveSkill[] {
    const terms = tokens(query);
    const latest = new Map<string, HiveSkill>();
    for (const skill of this.list(project)) {
      const key = `${skill.project ?? "general"}:${skill.name}`;
      if (skill.status === "approved" && !latest.has(key)) latest.set(key, skill);
    }
    const ranked = [...latest.values()].map((skill) => {
      const words = tokens(`${skill.name.replaceAll("-", " ")} ${skill.description} ${skill.tags.join(" ")}`);
      const matches = [...terms].filter((word) => word.length > 2 && words.has(word));
      return { skill, score: matches.length };
    }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score || Number(b.skill.project !== null) - Number(a.skill.project !== null));
    let remaining = 6000;
    const result: HiveSkill[] = [];
    for (const { skill } of ranked) {
      const size = this.render(skill).length;
      if (size > remaining) continue;
      result.push(skill);
      remaining -= size;
      if (result.length === 2) break;
    }
    return result;
  }

  render(skill: HiveSkill): string {
    return `### ${skill.name}\n${skill.description}\n${skill.content}\n`;
  }

  context(project: string, query: string): { text: string; names: string[] } {
    const skills = this.relevant(project, query);
    for (const skill of skills) this.save({ ...skill, uses: skill.uses + 1 });
    return {
      text: [SKILL_INSTRUCTIONS, ...skills.map((s) => this.render(s))].join("\n\n"),
      names: skills.map((s) => s.name),
    };
  }
}
