import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readProjectFile, writeProjectDrawing } from "./files";

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "hive-preview-")); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test("previews project text, including empty files and absolute links", async () => {
  await writeFile(join(root, "code.ts"), "const greeting = 'hello';\n");
  await writeFile(join(root, "empty"), "");
  expect(await readProjectFile(root, "code.ts")).toBe("const greeting = 'hello';\n");
  expect(await readProjectFile(root, join(root, "empty"))).toBe("");
});

test("rejects paths and symlinks outside the project", async () => {
  await symlink(tmpdir(), join(root, "outside"));
  await expect(readProjectFile(root, "../elsewhere")).rejects.toThrow("outside");
  await expect(readProjectFile(root, "outside")).rejects.toThrow("outside");
});

test("rejects binary and oversized previews", async () => {
  await writeFile(join(root, "binary"), new Uint8Array([1, 0, 2]));
  await writeFile(join(root, "large"), "a".repeat(512 * 1024 + 1));
  await expect(readProjectFile(root, "binary")).rejects.toThrow("Binary");
  await expect(readProjectFile(root, "large")).rejects.toThrow("512 KB");
});

test("saves drawings but no other project files", async () => {
  await writeFile(join(root, "plan.excalidraw"), "");
  await writeFile(join(root, "code.ts"), "keep");
  await writeProjectDrawing(root, "plan.excalidraw", "{\"type\":\"excalidraw\"}");
  expect(await readProjectFile(root, "plan.excalidraw")).toBe("{\"type\":\"excalidraw\"}");
  await expect(writeProjectDrawing(root, "code.ts", "changed")).rejects.toThrow(".excalidraw");
  await expect(writeProjectDrawing(root, "../x.excalidraw", "{}")).rejects.toThrow("outside");
});
