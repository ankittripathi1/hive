import { readdir, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { DiffHunk, FileContent, FileDiff } from "../shared/files";

// Runs git without a shell and returns its output, error text and exit code.
// --literal-pathspecs makes git treat file names as plain names, not patterns.
export async function git(cwd: string, args: string[]) {
  const process = Bun.spawn(["git", "--literal-pathspecs", ...args], {
    cwd,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, error, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ]);
  return { output, error, code };
}

// Like git(), but throws with git's own message when it fails.
export async function checkedGit(cwd: string, args: string[]) {
  const result = await git(cwd, args);
  if (result.code !== 0) throw new Error(result.error.trim() || "Git failed");
  return result.output;
}

// Splits git's NUL-separated (-z) output into paths.
export function paths(output: string) {
  return output.split("\0").filter(Boolean);
}

// Lists project files for FileTree, with a cap of 5000 entries.
export async function listFiles(cwd: string): Promise<string[]> {
  const result = await git(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  if (result.code === 0) return [...new Set(paths(result.output))].sort().slice(0, 5000);

  const files: string[] = [];
  async function walk(folder: string) {
    const entries = await readdir(join(cwd, folder), { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= 5000) return;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".") && entry.name !== "node_modules") await walk(path);
      } else if (entry.isFile()) {
        files.push(path);
      }
    }
  }
  await walk("");
  return files.sort();
}

// Throws when `path` is not inside `cwd`.
function assertInside(cwd: string, path: string) {
  const rel = relative(cwd, path);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error("File path is outside the project folder");
  }
}

// Resolves a project-relative path and makes sure it stays inside the project.
export async function safePath(cwd: string, path: string) {
  const root = resolve(cwd);
  const target = resolve(root, path);
  assertInside(root, target);
  const [realRoot, realTarget] = await Promise.all([realpath(root), realpath(target)]);
  // Check symlinks too, so a link cannot expose a file outside the project.
  assertInside(realRoot, realTarget);
  return realTarget;
}

// Reads a file for FileViewer, refusing paths outside the project and large or binary content.
export async function readFile(cwd: string, path: string): Promise<FileContent> {
  const file = Bun.file(await safePath(cwd, path));
  const tooBig = file.size > 500 * 1024;
  const binary = new Uint8Array(await file.slice(0, 8192).arrayBuffer()).includes(0);
  return { path, content: tooBig || binary ? "" : await file.text(), tooBig, binary };
}

// Hunk headers reset both counters. Added lines advance only the new counter.
export function parseHunks(patch: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let hunk: DiffHunk | undefined;
  let oldNo = 0;
  let newNo = 0;
  for (const line of patch.split("\n")) {
    const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (header) {
      oldNo = Number(header[1]);
      newNo = Number(header[2]);
      hunk = { header: line, lines: [] };
      hunks.push(hunk);
    } else if (hunk) {
      const text = line.slice(1);
      if (line.startsWith("+")) hunk.lines.push({ kind: "add", text, newNo: newNo++ });
      else if (line.startsWith("-")) hunk.lines.push({ kind: "del", text, oldNo: oldNo++ });
      else if (line.startsWith(" ")) hunk.lines.push({ kind: "ctx", text, oldNo: oldNo++, newNo: newNo++ });
    }
  }
  return hunks;
}

// Returns branch and local changes for DiffView. Without a base, compares local files to HEAD.
export async function getDiff(cwd: string, base?: string): Promise<FileDiff[]> {
  if ((await git(cwd, ["rev-parse", "--is-inside-work-tree"])).output.trim() !== "true") return [];
  let revision: string;
  if (base !== undefined) {
    const baseId = (await checkedGit(cwd, ["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`])).trim();
    // Compare the whole working tree to the shared ancestor, including staged edits.
    revision = (await checkedGit(cwd, ["merge-base", "HEAD", baseId])).trim();
  } else {
    const head = await git(cwd, ["rev-parse", "--verify", "HEAD"]);
    revision = head.code === 0 ? head.output.trim() : (await checkedGit(cwd, ["hash-object", "-t", "tree", "--stdin"])).trim();
  }
  const options = ["diff", "--relative", "--no-ext-diff", "--no-textconv", "--no-color", "--find-renames"];
  // NUL-separated names avoid guessing how Git quotes spaces, tabs and Unicode.
  const entries = paths(await checkedGit(cwd, [...options, "--name-status", "-z", revision, "--"]));
  const diffs: FileDiff[] = [];
  for (let i = 0; i < entries.length;) {
    const code = entries[i++];
    const firstPath = entries[i++];
    const renamed = code.startsWith("R");
    const path = renamed ? entries[i++] : firstPath;
    const patch = await checkedGit(cwd, [...options, "--patch", revision, "--", firstPath, ...(renamed ? [path] : [])]);
    diffs.push({
      path,
      ...(renamed ? { oldPath: firstPath } : {}),
      status: renamed ? "renamed" : code === "A" ? "added" : code === "D" ? "deleted" : "modified",
      binary: /^Binary files .* differ$/m.test(patch),
      hunks: parseHunks(patch),
    });
  }

  const untracked = paths(await checkedGit(cwd, ["ls-files", "-z", "--others", "--exclude-standard"]));
  for (const path of untracked) {
    const file = Bun.file(await safePath(cwd, path));
    const binary = new Uint8Array(await file.slice(0, 8192).arrayBuffer()).includes(0);
    const content = binary ? "" : await file.text();
    const lines = content === "" ? [] : content.split("\n");
    if (content.endsWith("\n")) lines.pop();
    diffs.push({
      path,
      status: "added",
      binary,
      hunks: lines.length === 0 ? [] : [{
        header: `@@ -0,0 +1,${lines.length} @@`,
        lines: lines.map((text, index) => ({ kind: "add", text, newNo: index + 1 })),
      }],
    });
  }
  return diffs.sort((a, b) => a.path.localeCompare(b.path));
}

// Read-only previews stay within the selected project, including through symlinks.
export async function readProjectFile(cwd: string, path: string): Promise<string> {
  const target = await safePath(cwd, path);
  if (!(await stat(target)).isFile()) throw new Error("Select a file to preview");
  const limit = 512 * 1024;
  const bytes = new Uint8Array(await Bun.file(target).slice(0, limit + 1).arrayBuffer());
  if (bytes.length > limit) throw new Error("Files larger than 512 KB can be opened in your editor");
  if (bytes.includes(0)) throw new Error("Binary files cannot be previewed as text");
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}


// A file git doesn't track yet, shown as one hunk that adds every line.
export async function untrackedDiff(cwd: string, path: string): Promise<FileDiff> {
  const file = Bun.file(await safePath(cwd, path));
  const binary = new Uint8Array(await file.slice(0, 8192).arrayBuffer()).includes(0);
  const content = binary ? "" : await file.text();
  const lines = content === "" ? [] : content.split("\n");
  if (content.endsWith("\n")) lines.pop();
  return {
    path,
    status: "added",
    binary,
    hunks: lines.length === 0 ? [] : [{
      header: `@@ -0,0 +1,${lines.length} @@`,
      lines: lines.map((text, index) => ({ kind: "add", text, newNo: index + 1 })),
    }],
  };
}
