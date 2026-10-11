import { rm } from "node:fs/promises";
import type { FileDiff } from "../shared/files";
import type { ChangeList, GitChange, GitCommit, GitStatus } from "../shared/git";
import { checkedGit, git, paths, parseHunks, safePath, untrackedDiff } from "./files";

// The source control behind the Changes tab: status, per-file diffs, stage,
// unstage, discard, commit and the recent history. Every path is relative to
// `cwd`, the project folder or a worktree bee's folder.

const DIFF = ["diff", "--relative", "--no-ext-diff", "--no-textconv", "--no-color", "--find-renames"];

// Status letters from `git status --porcelain` and what they mean.
const LETTERS: Record<string, GitChange["status"]> = {
  M: "modified",
  T: "modified",
  A: "added",
  C: "added",
  D: "deleted",
  R: "renamed",
};
// The XY pairs git uses for files with merge conflicts.
const CONFLICTS = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);

// Reads `git status --porcelain=v1 -z --branch`. Empty lists outside a repo.
// --no-optional-locks stops status from rewriting .git/index, which the file
// watcher would see as a change, and reload the status again, in a loop.
export async function gitStatus(cwd: string): Promise<GitStatus> {
  const result = await git(cwd, ["--no-optional-locks", "status", "--porcelain=v1", "-z", "--branch", "--untracked-files=all"]);
  if (result.code !== 0) return { branch: null, staged: [], unstaged: [] };
  return parseStatus(result.output);
}

// Exported for tests. With -z a rename is "R  new\0old\0", new path first.
export function parseStatus(output: string): GitStatus {
  const entries = paths(output);
  const status: GitStatus = { branch: null, staged: [], unstaged: [] };
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.startsWith("## ")) {
      status.branch = parseBranch(entry.slice(3));
      continue;
    }
    const xy = entry.slice(0, 2);
    const path = entry.slice(3);
    const [x, y] = xy;
    if (xy === "??") {
      status.unstaged.push({ path, status: "untracked" });
      continue;
    }
    if (CONFLICTS.has(xy)) {
      status.unstaged.push({ path, status: "conflicted" });
      continue;
    }
    const oldPath = x === "R" || x === "C" ? entries[++i] : undefined;
    if (LETTERS[x]) status.staged.push({ path, ...(x === "R" ? { oldPath } : {}), status: LETTERS[x] });
    if (LETTERS[y]) status.unstaged.push({ path, status: LETTERS[y] });
  }
  return status;
}

// "main...origin/main [ahead 1]" is main, "No commits yet on main" is main,
// and "HEAD (no branch)" is detached, so null.
function parseBranch(text: string): string | null {
  const fresh = /^(?:No commits yet|Initial commit) on (.+)$/.exec(text);
  if (fresh) return fresh[1];
  if (text.startsWith("HEAD (no branch)")) return null;
  return text.split("...")[0].split(" ")[0];
}

// Where the branch left `base`: the newest commit both share.
async function forkPoint(cwd: string, base: string) {
  return (await checkedGit(cwd, ["merge-base", "HEAD", "--end-of-options", base])).trim();
}

// The files committed on this branch since it left `base`. Edits not
// committed yet are in gitStatus instead.
export async function gitBranchChanges(cwd: string, base: string): Promise<GitChange[]> {
  const fork = await forkPoint(cwd, base);
  return parseNameStatus(await checkedGit(cwd, [...DIFF, "--name-status", "-z", fork, "HEAD", "--"]));
}

// Exported for tests. With -z a rename is "R100\0old\0new", old path first.
export function parseNameStatus(output: string): GitChange[] {
  const entries = paths(output);
  const changes: GitChange[] = [];
  for (let i = 0; i < entries.length; ) {
    const letter = entries[i++][0];
    if (letter === "R" || letter === "C") {
      const oldPath = entries[i++];
      const path = entries[i++];
      changes.push(letter === "R" ? { path, oldPath, status: "renamed" } : { path, status: "added" });
    } else changes.push({ path: entries[i++], status: LETTERS[letter] ?? "modified" });
  }
  return changes;
}

// One file's diff: what's staged (index against HEAD), what isn't (working
// tree against the index), or what the branch committed since `base`.
// An untracked file shows as all added.
export async function gitFileDiff(cwd: string, change: GitChange, list: ChangeList, base?: string): Promise<FileDiff> {
  if (list === "unstaged" && change.status === "untracked") return untrackedDiff(cwd, change.path);
  if (list === "branch" && !base) throw new Error("This session has no base branch to compare with.");
  const files = change.oldPath ? [change.oldPath, change.path] : [change.path];
  const range = list === "staged" ? ["--cached"] : list === "branch" ? [await forkPoint(cwd, base!), "HEAD"] : [];
  const patch = await checkedGit(cwd, [...DIFF, ...range, "--patch", "--", ...files]);
  return {
    path: change.path,
    ...(change.oldPath ? { oldPath: change.oldPath } : {}),
    status: change.status === "untracked" ? "added" : change.status === "conflicted" ? "modified" : change.status,
    binary: /^Binary files .* differ$/m.test(patch),
    hunks: parseHunks(patch),
  };
}

// Adds the files to the index, including deletions.
export async function gitStage(cwd: string, files: string[]) {
  if (files.length) await checkedGit(cwd, ["add", "-A", "--", ...files]);
}

// Takes the files out of the index and keeps the working tree as it is.
// Before the first commit there's no HEAD to restore from, so they're removed
// from the index instead.
export async function gitUnstage(cwd: string, files: string[]) {
  if (!files.length) return;
  const head = await git(cwd, ["rev-parse", "--verify", "-q", "HEAD"]);
  if (head.code === 0) await checkedGit(cwd, ["restore", "--staged", "--", ...files]);
  else await checkedGit(cwd, ["rm", "--cached", "-r", "-q", "--", ...files]);
}

// Throws away unstaged edits: tracked files go back to their staged (or
// committed) content, and untracked files are deleted. Staged edits stay.
export async function gitDiscard(cwd: string, changes: GitChange[]) {
  if (changes.some((c) => c.status === "conflicted")) throw new Error("Resolve the merge conflicts first.");
  const tracked = changes.filter((c) => c.status !== "untracked").map((c) => c.path);
  if (tracked.length) await checkedGit(cwd, ["restore", "--worktree", "--", ...tracked]);
  for (const change of changes) {
    if (change.status === "untracked") await rm(await safePath(cwd, change.path));
  }
}

// Commits what's staged. When nothing is staged it stages every change first,
// like VS Code's smart commit. Hooks run as usual, and their error comes back.
export async function gitCommit(cwd: string, message: string) {
  const text = message.trim();
  if (!text) throw new Error("Write a commit message first.");
  const { staged, unstaged } = await gitStatus(cwd);
  if (unstaged.some((c) => c.status === "conflicted")) throw new Error("Resolve the merge conflicts first.");
  if (!staged.length) {
    if (!unstaged.length) throw new Error("There's nothing to commit.");
    await checkedGit(cwd, ["add", "-A"]);
  }
  await checkedGit(cwd, ["commit", "-q", "-m", text]);
}

// The newest commits on HEAD, for the Graph list. Empty before the first commit.
export async function gitLog(cwd: string, limit = 100): Promise<GitCommit[]> {
  const result = await git(cwd, ["log", `-n${limit}`, "--format=%H%x1f%s%x1f%an%x1f%at%x1f%D%x1e", "HEAD", "--"]);
  if (result.code !== 0) return [];
  return parseLog(result.output);
}

// Exported for tests. Fields are split by 0x1f and commits by 0x1e.
export function parseLog(output: string): GitCommit[] {
  return output
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [hash, subject, author, time, decorations] = record.split("\x1f");
      let head = false;
      const refs: string[] = [];
      for (const ref of decorations ? decorations.split(", ") : []) {
        if (ref === "HEAD") head = true;
        else if (ref.startsWith("HEAD -> ")) {
          head = true;
          refs.push(ref.slice(8));
        } else refs.push(ref.replace(/^tag: /, ""));
      }
      return { hash, subject, author, time: Number(time) * 1000, refs, head };
    });
}
