import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitBranchChanges, gitCommit, gitDiscard, gitFileDiff, gitLog, gitStage, gitStatus, gitUnstage, parseLog, parseNameStatus, parseStatus } from "./sourceControl";

test("parseStatus splits staged and unstaged, with renames and conflicts", () => {
  const output = [
    "## main...origin/main [ahead 1]",
    "MM both.ts",
    "R  new.ts",
    "old.ts",
    "A  added.ts",
    " D gone.ts",
    "UU fight.ts",
    "?? fresh.ts",
    "",
  ].join("\0");
  expect(parseStatus(output)).toEqual({
    branch: "main",
    staged: [
      { path: "both.ts", status: "modified" },
      { path: "new.ts", oldPath: "old.ts", status: "renamed" },
      { path: "added.ts", status: "added" },
    ],
    unstaged: [
      { path: "both.ts", status: "modified" },
      { path: "gone.ts", status: "deleted" },
      { path: "fight.ts", status: "conflicted" },
      { path: "fresh.ts", status: "untracked" },
    ],
  });
});

test("parseStatus reads a branch with no commits and a detached HEAD", () => {
  expect(parseStatus("## No commits yet on trunk\0").branch).toBe("trunk");
  expect(parseStatus("## HEAD (no branch)\0").branch).toBeNull();
});

test("parseLog reads refs and HEAD", () => {
  const output = "abc\x1fFix it\x1fAnn\x1f10\x1fHEAD -> main, origin/main, tag: v1\x1e\ndef\x1fStart\x1fBo\x1f5\x1f\x1e\n";
  expect(parseLog(output)).toEqual([
    { hash: "abc", subject: "Fix it", author: "Ann", time: 10_000, refs: ["main", "origin/main", "v1"], head: true },
    { hash: "def", subject: "Start", author: "Bo", time: 5_000, refs: [], head: false },
  ]);
});

let repo = "";

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "hive-git-"));
  for (const args of [["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T"]]) {
    Bun.spawnSync(["git", ...args], { cwd: repo });
  }
});

afterEach(() => rm(repo, { recursive: true, force: true }));

test("stage, unstage, commit and discard work in a real repo", async () => {
  await writeFile(join(repo, "a.txt"), "one\n");
  await gitStage(repo, ["a.txt"]);
  expect((await gitStatus(repo)).staged).toEqual([{ path: "a.txt", status: "added" }]);

  // Before the first commit there's no HEAD, so unstaging uses rm --cached.
  await gitUnstage(repo, ["a.txt"]);
  expect((await gitStatus(repo)).unstaged).toEqual([{ path: "a.txt", status: "untracked" }]);

  // Nothing staged, so commit stages everything first.
  await gitCommit(repo, "First");
  expect((await gitLog(repo)).map((c) => [c.subject, c.refs, c.head])).toEqual([["First", ["main"], true]]);

  await writeFile(join(repo, "a.txt"), "two\n");
  await writeFile(join(repo, "b.txt"), "new\n");
  await gitDiscard(repo, (await gitStatus(repo)).unstaged);
  expect(await gitStatus(repo)).toEqual({ branch: "main", staged: [], unstaged: [] });
  expect(await Bun.file(join(repo, "a.txt")).text()).toBe("one\n");

  await expect(gitCommit(repo, "Empty")).rejects.toThrow("nothing to commit");
});

test("parseNameStatus reads renames with the old path first", () => {
  expect(parseNameStatus(["M", "a.ts", "R100", "old.ts", "new.ts", "A", "b.ts", "D", "c.ts", ""].join("\0"))).toEqual([
    { path: "a.ts", status: "modified" },
    { path: "new.ts", oldPath: "old.ts", status: "renamed" },
    { path: "b.ts", status: "added" },
    { path: "c.ts", status: "deleted" },
  ]);
});

test("a branch lists and diffs only what it committed since its base", async () => {
  await writeFile(join(repo, "a.txt"), "one\n");
  await gitCommit(repo, "First");
  Bun.spawnSync(["git", "checkout", "-q", "-b", "bee"], { cwd: repo });
  await writeFile(join(repo, "a.txt"), "two\n");
  await gitCommit(repo, "On the branch");
  // Not committed yet, so it's in gitStatus and not in the branch list.
  await writeFile(join(repo, "b.txt"), "new\n");

  const changes = await gitBranchChanges(repo, "main");
  expect(changes).toEqual([{ path: "a.txt", status: "modified" }]);
  const diff = await gitFileDiff(repo, changes[0], "branch", "main");
  expect(diff.hunks[0].lines.map((l) => `${l.kind} ${l.text}`)).toEqual(["del one", "add two"]);
});
