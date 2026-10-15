import { z } from "zod";
import type { Task } from "../../../shared/tasks";

export const TASK_DRAG_TYPE = "application/x-hive-task";
const attachmentSchema = z.object({
  key: z.string().min(1).max(4096),
  title: z.string().min(1).max(1000),
  ref: z.string().min(1).max(4096),
});
// A task dropped on the composer. It shows by title; the agent gets only `ref`.
export type TaskAttachment = z.infer<typeof attachmentSchema>;

// The full task text, used as the first message when starting a task.
export function taskPrompt(cwd: string, task: Task): string {
  const where = task.source === "github"
    ? `GitHub issue #${task.id} (${task.url ?? "URL unavailable"})`
    : `the Tatr task in ${cwd}/tasks/${task.id}/TASK.md`;
  return [`Work on ${where}.`, "", `# ${task.title}`, task.body ? `\n${task.body}` : ""].join("\n").trimEnd();
}

// Where the agent can read the task: the TASK.md path relative to the
// project, or the GitHub issue URL.
export function taskRef(task: Task): string {
  if (task.source === "github") return task.url ?? `GitHub issue #${task.id}`;
  return `./tasks/${task.id}/TASK.md`;
}

export function taskAttachment(cwd: string, task: Task): TaskAttachment {
  return { key: `${cwd}:${task.source}:${task.id}`, title: task.title, ref: taskRef(task) };
}

export function parseTaskAttachment(data: string): TaskAttachment | undefined {
  try {
    const parsed = attachmentSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}

// A dropped task's title as it sits in the composer text.
export type TaskRange = { from: number; to: number; task: TaskAttachment };

// Puts a task's title at the caret, with spaces so it doesn't touch the
// words around it. Returns the new text and where the caret goes.
export function insertTaskTitle(text: string, caret: number, title: string): { text: string; cursor: number } {
  const before = text.slice(0, caret);
  const after = text.slice(caret);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = /^\s/.test(after) ? "" : " ";
  const inserted = `${lead}${title}${trail}`;
  return { text: before + inserted + after, cursor: caret + inserted.length };
}

// Where each task's title is in the text, first match only, in text order.
// A task whose title was edited away has no range.
export function taskRanges(text: string, tasks: TaskAttachment[]): TaskRange[] {
  const ranges: TaskRange[] = [];
  for (const task of tasks) {
    let from = text.indexOf(task.title);
    // Skip matches inside another task's title.
    while (from !== -1 && ranges.some((r) => from < r.to && from + task.title.length > r.from)) from = text.indexOf(task.title, from + 1);
    if (from !== -1) ranges.push({ from, to: from + task.title.length, task });
  }
  return ranges.sort((a, b) => a.from - b.from);
}

// Swaps each task's title in the message for its ref, so the agent gets
// only the file path or issue URL.
export function expandTaskRefs(message: string, tasks: TaskAttachment[]): string {
  let out = message;
  for (const r of taskRanges(message, tasks).reverse()) out = out.slice(0, r.from) + r.task.ref + out.slice(r.to);
  return out;
}
