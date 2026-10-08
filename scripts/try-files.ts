import assert from "node:assert/strict";
import { mkdtemp, mkdir, rename, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDiff, listFiles, readFile } from "../src/bun/files";

const root = await mkdtemp(join(tmpdir(), "hive-files-"));
const cwd = join(root, "repo");
await mkdir(cwd);

async function git(...args: string[]) {
  const process = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const error = await new Response(process.stderr).text();
  assert.equal(await process.exited, 0, error);
}

try {
  await git("init", "-b", "master");
  await git("config", "user.name", "Files check");
  await git("config", "user.email", "files@example.test");
  await Bun.write(join(cwd, "edit.txt"), "one\ntwo\nthree\n");
  await Bun.write(join(cwd, "old name.txt"), "keep me\nkeep this too\nkeep a third line\n");
  await Bun.write(join(cwd, "delete.txt"), "remove me\n");
  await Bun.write(join(cwd, "tracked.dat"), new Uint8Array([0, 1, 2]));
  await Bun.write(join(cwd, ".gitignore"), "ignored.txt\n");
  await git("add", ".");
  await git("commit", "-m", "Initial files");
  await git("checkout", "-b", "feature");
  await Bun.write(join(cwd, "branch.txt"), "branch change\n");
  await git("add", ".");
  await git("commit", "-m", "Branch change");
  await git("checkout", "master");
  await Bun.write(join(cwd, "master-only.txt"), "not a feature change\n");
  await git("add", ".");
  await git("commit", "-m", "Master moved forward");
  await git("checkout", "feature");
  await Bun.write(join(cwd, "edit.txt"), "one\nstaged\nthree\n");
  await git("add", "edit.txt");
  await Bun.write(join(cwd, "edit.txt"), "one\nstaged\nworking\n");
  await rename(join(cwd, "old name.txt"), join(cwd, "new name.txt"));
  await Bun.write(join(cwd, "new name.txt"), "keep me\nkeep this too\nkeep a third line\nextra\n");
  await git("add", "old name.txt", "new name.txt");
  await Bun.write(join(cwd, "tracked.dat"), new Uint8Array([0, 3, 4]));
  await rm(join(cwd, "delete.txt"));
  await Bun.write(join(cwd, "untracked\t雪.txt"), "new\nlast");
  await Bun.write(join(cwd, "empty.txt"), "");
  await Bun.write(join(cwd, "binary.dat"), new Uint8Array([65, 0, 66]));
  await Bun.write(join(cwd, "large.txt"), "x".repeat(500 * 1024 + 1));
  await Bun.write(join(cwd, "ignored.txt"), "ignored");

  const files = await listFiles(cwd);
  console.log("listFiles:", files);
  assert.deepEqual(files, [...files].sort());
  assert(files.includes("new name.txt") && files.includes("untracked\t雪.txt"));
  assert(!files.includes("ignored.txt"));
  const file = await readFile(cwd, "edit.txt");
  console.log("readFile:", file);
  assert.equal(file.content, "one\nstaged\nworking\n");
  assert.equal((await readFile(cwd, "missing/../edit.txt")).content, file.content);
  await assert.rejects(readFile(cwd, "../outside.txt"), /outside/);
  console.log("Path with .. refused");
  await Bun.write(join(root, "outside.txt"), "outside");
  await symlink(join(root, "outside.txt"), join(cwd, "escape.txt"));
  await assert.rejects(readFile(cwd, "escape.txt"), /outside/);
  await rm(join(cwd, "escape.txt"));
  assert.equal((await readFile(cwd, "binary.dat")).binary, true);
  assert.equal((await readFile(cwd, "large.txt")).tooBig, true);
  await rm(join(cwd, "large.txt"));

  for (const base of [undefined, "master"]) {
    const diffs = await getDiff(cwd, base);
    console.log(`getDiff(${base ?? "HEAD"}):`, JSON.stringify(diffs, null, 2));
    assert.equal(diffs.find((diff) => diff.path === "new name.txt")?.oldPath, "old name.txt");
    assert.equal(diffs.find((diff) => diff.path === "delete.txt")?.status, "deleted");
    assert.equal(diffs.find((diff) => diff.path === "binary.dat")?.binary, true);
    assert.equal(diffs.find((diff) => diff.path === "tracked.dat")?.binary, true);
    assert(diffs.find((diff) => diff.path === "new name.txt")?.hunks[0]?.lines.some((line) => line.kind === "add" && line.text === "extra"));
    assert.equal(diffs.find((diff) => diff.path === "empty.txt")?.hunks.length, 0);
    const additions = diffs.find((diff) => diff.path === "untracked\t雪.txt")?.hunks[0]?.lines;
    assert.deepEqual(additions, [
      { kind: "add", text: "new", newNo: 1 },
      { kind: "add", text: "last", newNo: 2 },
    ]);
    const lines = diffs.find((diff) => diff.path === "edit.txt")?.hunks[0]?.lines;
    assert(lines?.some((line) => line.kind === "ctx" && line.oldNo === 1 && line.newNo === 1));
    assert(lines?.some((line) => line.kind === "del" && line.text === "two" && line.oldNo === 2));
    assert(lines?.some((line) => line.kind === "add" && line.text === "working" && line.newNo === 3));
    assert.equal(diffs.some((diff) => diff.path === "branch.txt"), !!base);
    assert(!diffs.some((diff) => diff.path === "master-only.txt"));
  }

  const plain = join(root, "plain");
  await mkdir(join(plain, "visible"), { recursive: true });
  for (const folder of [".hidden", "node_modules", ".git"]) {
    await mkdir(join(plain, folder));
    await Bun.write(join(plain, folder, "skip.txt"), "skip");
  }
  await Bun.write(join(plain, "visible", "file.txt"), "plain");
  assert.deepEqual(await listFiles(plain), ["visible/file.txt"]);
  assert.deepEqual(await getDiff(plain), []);
  const fresh = join(root, "fresh");
  await mkdir(fresh);
  const process = Bun.spawn(["git", "init", "-q", fresh], { stdout: "ignore", stderr: "pipe" });
  assert.equal(await process.exited, 0);
  await Bun.write(join(fresh, "first.txt"), "first\n");
  assert.equal((await getDiff(fresh))[0]?.status, "added");
  console.log("PASS: files, safe reads, staged and working changes, merge base, renames, deletions, binary and untracked files");
} finally {
  await rm(root, { recursive: true, force: true });
}
