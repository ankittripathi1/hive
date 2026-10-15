import type { Bee, ProviderInfo } from "../../shared/bee";

// How long ago a time was, short like a chat app: "now", "5m", "3h", "2d".
export function timeAgo(ms: number, now = Date.now()): string {
  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

// 1234 -> "1.2k", 1234567 -> "1.2M". For token counts.
export function compactNumber(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

// The display name for a model id, like "sonnet" -> "Sonnet 5.5", using the
// provider's live model list. Falls back to the id itself.
export function modelName(providers: ProviderInfo[], provider: string, model: string): string {
  return providers.find((p) => p.id === provider)?.models.find((m) => m.id === model)?.name ?? model;
}

// A bee's state in a word or two, for headers and lists.
export function beeStatus(bee: Bee): "needs you" | "working" | "waiting" {
  if (bee.permissionRequests.length > 0) return "needs you";
  return bee.busy ? "working" : "waiting";
}
