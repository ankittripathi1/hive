import { useCallback, useEffect, useState } from "react";
import type { GitChange, GitCommit, GitStatus } from "../../../shared/git";
import { rpc } from "@/rpc";

// A folder's git status and recent commits: a project, or a worktree bee's
// folder. A worktree also loads what its branch committed since its base.
// Loads again whenever `reloadKey` changes, like when files change, and after
// reload(). `status` is null until the first load ends, and stays null when
// `cwd` is null.
export function useGit(cwd: string | null, reloadKey: unknown, worktree = false) {
  // Keep the folder with its result so a render after switching worktrees
  // cannot reconcile the new session's preview against the old folder's files.
  const [data, setData] = useState<{ cwd: string; status: GitStatus; log: GitCommit[]; branch: GitChange[] } | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    if (!cwd) return;
    let cancelled = false;
    Promise.all([
      rpc.request.gitStatus({ cwd }),
      rpc.request.gitLog({ cwd }),
      worktree ? rpc.request.gitBranchChanges({ cwd }) : [],
    ]).then(
      ([nextStatus, nextLog, nextBranch]) => {
        if (cancelled) return;
        setData({ cwd, status: nextStatus, log: nextLog, branch: nextBranch });
      },
      (e) => {
        console.error("useGit:", e);
        if (!cancelled) setData(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cwd, worktree, reloadKey, reloads]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);
  const current = data?.cwd === cwd ? data : null;
  return { status: current?.status ?? null, log: current?.log ?? [], branch: current?.branch ?? [], reload };
}
