import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listTasks, listTatrTasks, parseTatrTask } from "./tasks";

test("parseTatrTask reads the title, fields and body", () => {
  const task = parseTatrTask(
    "20261010-091139",
    "# Show tasks in the UI\r\n\r\n- STATUS: OPEN\r\n- PRIORITY: 200\r\n- TAGS: feat, Ui\r\n\r\nFirst line.\r\n\r\n- a list item: not a field\r\n",
  );
  expect(task).toEqual({
    source: "tatr",
    id: "20261010-091139",
    title: "Show tasks in the UI",
    open: true,
    priority: 200,
    tags: ["feat", "Ui"],
    body: "First line.\n\n- a list item: not a field",
  });
});

test("parseTatrTask treats only CLOSED as closed, like tatr ls", () => {
  expect(parseTatrTask("a", "# t\n- STATUS: closed\n").open).toBe(false);
  expect(parseTatrTask("a", "# t\n- STATUS: DONE\n").open).toBe(true);
  expect(parseTatrTask("a", "# t\n").open).toBe(true);
});

test("parseTatrTask falls back to the id when the title or fields are missing", () => {
  const task = parseTatrTask("a", "Just a body.\n- PRIORITY: high\n");
  expect(task.title).toBe("a");
  expect(task.priority).toBeUndefined();
  expect(task.body).toBe("Just a body.\n- PRIORITY: high");
});

test("listTatrTasks skips folders without TASK.md and is null without tasks", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hive-tasks-"));
  expect(await listTatrTasks(dir)).toBeNull();

  mkdirSync(join(dir, "tasks", "empty"), { recursive: true });
  expect(await listTatrTasks(dir)).toBeNull();

  await Bun.write(join(dir, "tasks", "1", "TASK.md"), "# One\n- STATUS: OPEN\n");
  expect((await listTatrTasks(dir))?.map((t) => t.title)).toEqual(["One"]);
});

test("listTasks puts open tasks first, then by priority", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hive-tasks-"));
  await Bun.write(join(dir, "tasks", "1", "TASK.md"), "# closed\n- STATUS: CLOSED\n- PRIORITY: 900\n");
  await Bun.write(join(dir, "tasks", "2", "TASK.md"), "# low\n- STATUS: OPEN\n- PRIORITY: 100\n");
  await Bun.write(join(dir, "tasks", "3", "TASK.md"), "# high\n- STATUS: OPEN\n- PRIORITY: 300\n");

  const [tatr, ...others] = await listTasks(dir);
  expect(others).toEqual([]); // no git remote, so no GitHub source
  expect(tatr.tasks.map((t) => t.title)).toEqual(["high", "low", "closed"]);
});

test("listTasks puts ready-for-agent, then needs-triage, before other open tasks", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hive-tasks-"));
  await Bun.write(join(dir, "tasks", "1", "TASK.md"), "# other\n- STATUS: OPEN\n- PRIORITY: 900\n- TAGS: feat\n");
  await Bun.write(join(dir, "tasks", "2", "TASK.md"), "# triage\n- STATUS: OPEN\n- PRIORITY: 500\n- TAGS: needs-triage\n");
  await Bun.write(join(dir, "tasks", "3", "TASK.md"), "# ready low\n- STATUS: OPEN\n- PRIORITY: 100\n- TAGS: feat, ready-for-agent\n");
  await Bun.write(join(dir, "tasks", "4", "TASK.md"), "# ready high\n- STATUS: OPEN\n- PRIORITY: 300\n- TAGS: ready-for-agent\n");

  const [tatr] = await listTasks(dir);
  expect(tatr.tasks.map((t) => t.title)).toEqual(["ready high", "ready low", "triage", "other"]);
});
