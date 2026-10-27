import type { Bee } from "@shared/bee";

// Why a session is in the attention inbox. "needs-you" and "failed" block work;
// "done" is finished work the user hasn't looked at yet, and shows quieter.
export type AttentionKind = "needs-you" | "failed" | "done";
export type AttentionItem = { bee: Bee; kind: AttentionKind; at: number };

const ORDER: Record<AttentionKind, number> = { "needs-you": 0, failed: 1, done: 2 };

// Every session that wants the user, blockers first, newest first within a kind.
// Archived sessions are left out. A busy session's earlier finish is old news.
export function attentionItems(bees: Bee[]): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const bee of bees) {
    if (bee.archived) continue;
    const unseen = bee.lastTurn && bee.lastTurn.at > (bee.seenAt ?? 0) ? bee.lastTurn : undefined;
    if (bee.permissionRequests.length > 0) items.push({ bee, kind: "needs-you", at: bee.updatedAt });
    else if (unseen?.outcome === "failed") items.push({ bee, kind: "failed", at: unseen.at });
    else if (unseen?.outcome === "done" && !bee.busy) items.push({ bee, kind: "done", at: unseen.at });
  }
  return items.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.at - a.at);
}

// The bee whose status a collapsed project shows: one waiting for an answer
// wins over one that is only working, so activity can't hide an approval.
export function projectStatusBee(bees: Bee[]): Bee | undefined {
  const live = bees.filter((bee) => !bee.archived);
  return live.find((bee) => bee.permissionRequests.length > 0) ?? live.find((bee) => bee.busy || bee.compacting);
}

// Asks a session's transcript to scroll to its latest turn ("turn"), or to the
// bottom where a permission prompt waits ("latest"). It waits two frames, so a
// session that was hidden has been laid out before it scrolls.
export const SHOW_TURN_EVENT = "hive:show-turn";
export type ShowTurn = { beeId: string; to: "turn" | "latest" };
export function showTurn(detail: ShowTurn) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.dispatchEvent(new CustomEvent<ShowTurn>(SHOW_TURN_EVENT, { detail }));
  }));
}
