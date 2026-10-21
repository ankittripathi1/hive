import { z } from "zod";
import type { Block } from "./bee";

const status = z.enum(["pending", "in_progress", "inProgress", "completed"])
  .transform((value) => value === "inProgress" ? "in_progress" as const : value);
const codexPlan = z.object({
  explanation: z.string().nullish(),
  plan: z.array(z.object({ step: z.string().trim().min(1), status })),
});
const todoPlan = z.object({
  todos: z.array(z.object({ content: z.string().trim().min(1), status })),
});

export type AgentPlan = {
  explanation?: string;
  steps: { label: string; status: "pending" | "in_progress" | "completed" }[];
};

// Normalize provider plan tools without interpreting ordinary Markdown as live progress.
export function readAgentPlan(name: string, input: unknown): AgentPlan | null {
  if (name === "update_plan") {
    const parsed = codexPlan.safeParse(input);
    return parsed.success ? {
      explanation: parsed.data.explanation ?? undefined,
      steps: parsed.data.plan.map(({ step, status }) => ({ label: step, status })),
    } : null;
  }
  if (name === "TodoWrite") {
    const parsed = todoPlan.safeParse(input);
    return parsed.success ? {
      steps: parsed.data.todos.map(({ content, status }) => ({ label: content, status })),
    } : null;
  }
  return null;
}

// A failed tool call must not replace the last plan the provider actually saved.
export function latestAgentPlan(blocks: readonly Block[]): AgentPlan | null {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const block = blocks[i]!;
    if (block.kind !== "tool" || block.isError || block.output === undefined) continue;
    const plan = readAgentPlan(block.name, block.input);
    if (plan) return plan;
  }
  return null;
}
