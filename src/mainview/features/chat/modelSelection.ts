import type { ProviderId } from "../../../shared/bee";

// Mirrors the runtime restrictions: cloud model changes apply on the next turn,
// while provider handoffs and local subprocess restarts must wait until idle.
export function modelSelectionBlockedReason(current: ProviderId, next: ProviderId, busy: boolean): string | undefined {
  if (!busy) return;
  if (current !== next) return "Wait for this turn to finish before switching providers.";
  if (current === "ollama") return "Wait for the local model’s turn to finish before switching models.";
}
