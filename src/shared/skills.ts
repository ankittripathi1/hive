import { z } from "zod";

export const skillProposalSchema = z.object({
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  description: z.string().trim().min(1).max(300),
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  scope: z.enum(["project", "general"]),
  content: z.string().trim().min(1).max(5000).refine(
    (text) => ["When to use", "Procedure", "Pitfalls", "Verification"].every((heading) => text.includes(`## ${heading}\n`)),
    "Include When to use, Procedure, Pitfalls, and Verification sections.",
  ),
}).strict();

export const hiveSkillSchema = skillProposalSchema.omit({ scope: true }).extend({
  id: z.string().uuid(),
  project: z.string().nullable(),
  status: z.enum(["draft", "approved", "retired"]),
  createdAt: z.number(),
  editedAt: z.number().optional(), // User edits are never overwritten by automatic learning.
  uses: z.number().int().nonnegative(),
  source: z.object({
    beeId: z.string(), provider: z.string(), model: z.string(),
    evidence: z.array(z.object({ name: z.string(), output: z.string() })),
  }),
});
export type HiveSkill = z.infer<typeof hiveSkillSchema>;

// How Hive treats one skill in every session. See CONTEXT.md.
export type SkillState = "on" | "manual" | "off";

// A SKILL.md folder Hive found, with the state the user gave it.
// `source` is the skills folder it came from. `error` is set when the
// SKILL.md can't be read; the skill still has a state.
export type CatalogSkill = {
  name: string;
  description: string;
  source: string;
  path: string;
  state: SkillState;
  error?: string;
};
export type SkillEdit = Pick<HiveSkill, "name" | "description" | "tags" | "content" | "status">;
