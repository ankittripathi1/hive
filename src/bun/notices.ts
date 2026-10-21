import { basename } from "node:path";
import type { Bee } from "../shared/bee";

// Why a bee wants the user: its turn ended, it waits for an answer, or its session stopped with an error.
export type AttentionReason = "turn_done" | "permission" | "failed";

// What the user sees right now: whether Hive's window has focus, and which session is open.
export type Viewing = { focused: boolean; beeId: string | null };

export type Notice = { title: string; subtitle: string; body: string };

// Builds the macOS notice for a bee event, or undefined when the user can
// already see that session in a focused Hive window.
export function noticeFor(bee: Bee, reason: AttentionReason, viewing: Viewing): Notice | undefined {
  if (viewing.focused && viewing.beeId === bee.id) return undefined;
  const title = bee.role === "queen" ? "Queen Bee" : bee.title;
  const subtitle = basename(bee.cwd);
  if (reason === "permission")
    return { title, subtitle, body: `Needs your answer: ${bee.permissionRequests.at(-1)?.title ?? "a permission request"}` };
  if (reason === "failed") return { title, subtitle, body: "Failed: the session stopped with an error." };
  return { title, subtitle, body: "Finished" };
}
