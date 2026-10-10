import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deleteFolder, deleteNote } from "./notes";

test("deleteNote removes a note but nothing outside the notes folder", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hive-notes-"));
  const root = join(dir, "notes");
  await Bun.write(join(root, "dsa/arrays.md"), "x");
  writeFileSync(join(dir, "outside.md"), "x");

  await deleteNote(root, "dsa/arrays.md");
  expect(existsSync(join(root, "dsa/arrays.md"))).toBe(false);

  await expect(deleteNote(root, "../outside.md")).rejects.toThrow();
  expect(existsSync(join(dir, "outside.md"))).toBe(true);
});

test("deleteFolder removes a folder but never the notes root or anything outside", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hive-notes-"));
  const root = join(dir, "notes");
  await Bun.write(join(root, "dsa/arrays.md"), "x");
  writeFileSync(join(dir, "outside.md"), "x");

  await expect(deleteFolder(root, "")).rejects.toThrow();
  await expect(deleteFolder(root, "..")).rejects.toThrow();
  expect(existsSync(join(dir, "outside.md"))).toBe(true);

  await deleteFolder(root, "dsa");
  expect(existsSync(join(root, "dsa"))).toBe(false);
  expect(existsSync(root)).toBe(true);
});
