import { z } from "zod";
import type { Task } from "../../shared/tasks";

export const TASK_DRAG_TYPE = "application/x-hive-task";
const attachmentSchema = z.object({
  key: z.string().min(1).max(4096),
  title: z.string().min(1).max(1000),
  prompt: z.string().min(1).max(200_000),
});
export type TaskAttachment = z.infer<typeof attachmentSchema>;

export function taskPrompt(cwd: string, task: Task): string {
  const where = task.source === "github"
    ? `GitHub issue #${task.id} (${task.url ?? "URL unavailable"})`
    : `the Tatr task in ${cwd}/tasks/${task.id}/TASK.md`;
  return [`Work on ${where}.`, "", `# ${task.title}`, task.body ? `\n${task.body}` : ""].join("\n").trimEnd();
}

export function taskAttachment(cwd: string, task: Task): TaskAttachment {
  return { key: `${cwd}:${task.source}:${task.id}`, title: task.title, prompt: taskPrompt(cwd, task) };
}

export function parseTaskAttachment(data: string): TaskAttachment | undefined {
  try {
    const parsed = attachmentSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}

export function withTaskAttachments(message: string, tasks: TaskAttachment[]): string {
  if (!tasks.length) return message;
  return [message.trim(), "[Attached tasks]", ...tasks.map((task) => task.prompt)].filter(Boolean).join("\n\n");
}
