import { useEffect, useState } from "react";
import type { TaskSourceResult } from "../../../shared/tasks";
import { rpc } from "@/rpc";

// The last result per project, so reopening a project shows its list at
// once while a fresh one loads. GitHub can take a few seconds.
const cache = new Map<string, TaskSourceResult[]>();

// A project's Tatr tasks and GitHub issues. Loads again whenever `reloadKey`
// changes, like on Refresh or a timer. `sources` is null until the first load
// ends, or when there's no project; `error` is set when the request failed.
export function useTasks(cwd: string | null, reloadKey: unknown) {
  const [sources, setSources] = useState<TaskSourceResult[] | null>(() => (cwd && cache.get(cwd)) || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setSources((cwd && cache.get(cwd)) || null);
    if (!cwd) return;
    setLoading(true);
    rpc.request.listTasks({ cwd }).then(
      (next) => {
        cache.set(cwd, next);
        if (cancelled) return;
        setSources(next);
        setError("");
      },
      (e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      },
    ).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cwd, reloadKey]);

  return { sources, loading, error };
}
