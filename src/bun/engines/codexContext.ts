import type { ContextUsage } from "../../shared/bee";

// Use the latest request, never cumulative session usage, for the context reading.
export function codexContext(reading: { last?: ContextUsage["latestUsage"]; modelContextWindow?: number | null }): ContextUsage | undefined {
  const { last, modelContextWindow } = reading;
  if (!last || !Number.isFinite(modelContextWindow) || !modelContextWindow || modelContextWindow <= 0
    || !Number.isFinite(last.inputTokens) || last.inputTokens < 0
    || !Number.isFinite(last.outputTokens) || last.outputTokens < 0) return undefined;
  const latestUsage: NonNullable<ContextUsage["latestUsage"]> = { inputTokens: last.inputTokens, outputTokens: last.outputTokens };
  for (const key of ["cachedInputTokens", "cacheWriteInputTokens", "reasoningOutputTokens"] as const) {
    const tokens = last[key];
    if (tokens !== undefined && Number.isFinite(tokens) && tokens >= 0) latestUsage[key] = tokens;
  }
  return {
    used: last.inputTokens + last.outputTokens,
    window: modelContextWindow,
    measuredAt: Date.now(),
    latestUsage,
  };
}
