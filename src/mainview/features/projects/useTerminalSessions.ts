import { useEffect, useState } from "react";
import type { TerminalSession } from "../../../shared/bee";
import { rpc } from "@/rpc";

// Claude sessions run in a terminal in this project, not yet in Hive. Skips
// loading when path is null. Loads again when `refresh` changes, like the
// project's bee count, since opening a session turns it into a bee.
export function useTerminalSessions(path: string | null, refresh: unknown = 0): TerminalSession[] {
  const [result, setResult] = useState<{ path: string | null; sessions: TerminalSession[] }>({ path: null, sessions: [] });
  useEffect(() => {
    let current = true;
    setResult({ path, sessions: [] });
    if (!path) return;
    rpc.request.listTerminalSessions({ cwd: path }).then(
      (sessions) => current && setResult({ path, sessions }),
      () => current && setResult({ path, sessions: [] }),
    );
    return () => { current = false; };
  }, [path, refresh]);
  return result.path === path ? result.sessions : [];
}
