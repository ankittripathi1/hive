import type { Bee } from "../shared/bee";

const HOUR = 60 * 60 * 1000;

// True when a worker bee should settle by itself: it has been idle for
// `hours`, nothing runs or waits for the user, and the user hasn't pinned it
// or unsettled it by hand. `hours` null means auto-settle is off.
export function shouldAutoSettle(bee: Bee, now: number, hours: number | null): boolean {
  if (hours === null) return false;
  if (bee.role !== "worker" || bee.archived || bee.settledAt !== undefined) return false;
  if (bee.pinned || bee.keepActive) return false;
  if (bee.busy || bee.compacting || bee.permissionRequests.length > 0) return false;
  return now - bee.updatedAt >= hours * HOUR;
}
