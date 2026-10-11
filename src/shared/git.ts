// One changed file in `git status`. A file can be in both lists, when part of
// its change is staged and part isn't.
export type GitChange = {
  path: string; // relative to the project folder
  oldPath?: string; // set for renames
  status: "added" | "modified" | "deleted" | "renamed" | "untracked" | "conflicted";
};

// Which list a changed file is in: staged, not staged, or committed on a
// worktree bee's branch since it left its base.
export type ChangeList = "staged" | "unstaged" | "branch";

// The project folder's git state for the Changes tab.
export type GitStatus = {
  branch: string | null; // null when HEAD is detached
  staged: GitChange[];
  unstaged: GitChange[]; // includes untracked and conflicted files
};

// One commit in the Graph list.
export type GitCommit = {
  hash: string;
  subject: string;
  author: string;
  time: number; // ms since epoch
  refs: string[]; // branch and tag names pointing at it, like "main" or "origin/main"
  head: boolean; // HEAD points here
};
