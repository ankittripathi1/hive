import { expect, test } from "bun:test";
import { taskAttachment, parseTaskAttachment, withTaskAttachments } from "./taskAttachment";
import type { Task } from "../../shared/tasks";

const task: Task = { source: "tatr", id: "task-1", title: "Fix sidebar", body: "Keep the chat at the bottom.", open: true, tags: [] };

test("task drags preserve their source, description and additional instructions", () => {
  const attachment = taskAttachment("/projects/hive", task);
  expect(parseTaskAttachment(JSON.stringify(attachment))).toEqual(attachment);
  const message = withTaskAttachments("Do this without restarting the app.", [attachment]);
  expect(message).toStartWith("Do this without restarting the app.");
  expect(message).toContain("/projects/hive/tasks/task-1/TASK.md");
  expect(message).toContain("Keep the chat at the bottom.");
  expect(withTaskAttachments("", [attachment])).toContain("Work on");
  expect(withTaskAttachments("  ordinary draft  ", [])).toBe("  ordinary draft  ");
});

test("GitHub references and tasks from different projects stay distinct", () => {
  const github = taskAttachment("/projects/hive", { ...task, source: "github", id: "42", url: "https://github.com/example/hive/issues/42" });
  expect(github.prompt).toContain("GitHub issue #42 (https://github.com/example/hive/issues/42)");
  expect(taskAttachment("/one", task).key).not.toBe(taskAttachment("/two", task).key);
});

test("invalid drag payloads are rejected", () => {
  for (const value of ["not json", "null", "{}", JSON.stringify({ key: "one", title: "Task", prompt: 5 })]) {
    expect(parseTaskAttachment(value)).toBeUndefined();
  }
});
