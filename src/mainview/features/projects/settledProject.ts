import type { Bee } from "@shared/bee";

// Empty projects stay available for their first session. Archived sessions don't count.
export function isSettledProject(path: string, bees: Bee[]): boolean {
  const sessions = bees.filter((bee) => bee.role === "worker" && bee.cwd === path && !bee.archived);
  return sessions.length > 0 && sessions.every((bee) =>
    bee.settledAt !== undefined && !bee.pinned && !bee.busy && !bee.compacting && bee.permissionRequests.length === 0,
  );
}
