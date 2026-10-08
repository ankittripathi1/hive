import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import type { Worktree } from "../shared/bee";
import { HIVE_DIR } from "./home";

// Runs git in a folder and returns its output. Arguments go straight to git,
// never through a shell, so paths and branch names can't run commands.
function git(cwd: string, args: string[]): { ok: boolean; out: string } {
  const result = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const out = (result.stdout.toString() + result.stderr.toString()).trim();
  return { ok: result.exitCode === 0, out };
}

// True when the folder is a git repo with at least one commit. A worktree
// needs a commit to branch from.
export function canMakeWorktree(path: string): boolean {
  return git(path, ["rev-parse", "--verify", "HEAD"]).ok;
}

// Makes a new branch and worktree for a bee, starting from the project's
// current branch. Worktrees live in ~/.hive/worktrees/<project>/<name>.
export function createWorktree(projectPath: string, beeId: string): Worktree {
  const base = git(projectPath, ["branch", "--show-current"]).out || "HEAD";
  const name = `bee-${beeId.slice(0, 8)}`;
  const path = join(HIVE_DIR, "worktrees", basename(projectPath), name);
  const branch = `hive/${name}`;
  mkdirSync(join(HIVE_DIR, "worktrees", basename(projectPath)), { recursive: true });

  const made = git(projectPath, ["worktree", "add", "-b", branch, path, base]);
  if (!made.ok) throw new Error(`Could not create a worktree: ${made.out}`);
  return { path, branch, base };
}

// Deletes a bee's worktree folder and its branch.
export function removeWorktree(projectPath: string, wt: Worktree) {
  git(projectPath, ["worktree", "remove", "--force", wt.path]);
  git(projectPath, ["branch", "-D", wt.branch]);
}

// Why a merge can't happen yet, so Hive can tell the user or the bee.
export type MergeProblem = "main-dirty" | "wrong-branch" | "bee-uncommitted" | "nothing-to-merge" | "conflict";

export type MergeResult = { ok: true; summary: string } | { ok: false; problem: MergeProblem; message: string };

// Merges a bee's branch into its base branch, in the project's main folder.
// It refuses to touch the main folder when it has uncommitted work or sits on
// another branch, and it aborts cleanly on a conflict, so the user's work is
// never mixed with a half-done merge.
export function mergeWorktree(projectPath: string, wt: Worktree, title: string): MergeResult {
  if (git(projectPath, ["status", "--porcelain"]).out !== "") {
    return { ok: false, problem: "main-dirty", message: "Your main folder has uncommitted changes. Commit or stash them first." };
  }
  const current = git(projectPath, ["branch", "--show-current"]).out;
  if (current !== wt.base) {
    return {
      ok: false,
      problem: "wrong-branch",
      message: `Your main folder is on "${current}", but this bee branched from "${wt.base}". Switch back to "${wt.base}" first.`,
    };
  }
  if (git(wt.path, ["status", "--porcelain"]).out !== "") {
    return { ok: false, problem: "bee-uncommitted", message: "The bee has changes it hasn't committed yet." };
  }
  const ahead = git(projectPath, ["rev-list", "--count", `${wt.base}..${wt.branch}`]).out;
  if (ahead === "0") {
    return { ok: false, problem: "nothing-to-merge", message: "The bee's branch has no new commits." };
  }

  const merged = git(projectPath, ["merge", "--no-ff", wt.branch, "-m", `Merge bee: ${title}`]);
  if (!merged.ok) {
    git(projectPath, ["merge", "--abort"]);
    return { ok: false, problem: "conflict", message: `The bee's branch conflicts with "${wt.base}".` };
  }
  return { ok: true, summary: `Merged ${ahead} commit(s) from ${wt.branch} into ${wt.base}.` };
}
