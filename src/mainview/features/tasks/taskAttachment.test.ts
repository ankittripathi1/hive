import { expect, test } from "bun:test";
import { expandTaskRefs, insertTaskTitle, parseTaskAttachment, taskAttachment, taskRanges } from "./taskAttachment";
import type { Task } from "../../../shared/tasks";

const task: Task = { source: "tatr", id: "task-1", title: "Fix sidebar", body: "Keep the chat at the bottom.", open: true, tags: [] };

test("a dropped task goes in at the caret and is sent as only its file path", () => {
  const attachment = taskAttachment("/projects/hive", task);
  expect(parseTaskAttachment(JSON.stringify(attachment))).toEqual(attachment);
  const next = insertTaskTitle("Please do then commit", "Please do".length, attachment.title);
  expect(next.text).toBe("Please do Fix sidebar then commit");
  expect(next.text.slice(0, next.cursor)).toBe("Please do Fix sidebar");
  expect(insertTaskTitle("", 0, attachment.title).text).toBe("Fix sidebar ");
  expect(expandTaskRefs(next.text, [attachment])).toBe("Please do ./tasks/task-1/TASK.md then commit");
  expect(expandTaskRefs("ordinary draft", [])).toBe("ordinary draft");
});

test("a task whose title was edited away is not sent", () => {
  const attachment = taskAttachment("/projects/hive", task);
  expect(taskRanges("Fix sidebr", [attachment])).toEqual([]);
  expect(expandTaskRefs("Fix sidebr", [attachment])).toBe("Fix sidebr");
});

test("GitHub issues send their URL, and tasks from different projects stay distinct", () => {
  const github = taskAttachment("/projects/hive", { ...task, source: "github", id: "42", url: "https://github.com/example/hive/issues/42" });
  expect(github.ref).toBe("https://github.com/example/hive/issues/42");
  expect(taskAttachment("/one", task).key).not.toBe(taskAttachment("/two", task).key);
});

test("invalid drag payloads are rejected", () => {
  for (const value of ["not json", "null", "{}", JSON.stringify({ key: "one", title: "Task", ref: 5 })]) {
    expect(parseTaskAttachment(value)).toBeUndefined();
  }
});
