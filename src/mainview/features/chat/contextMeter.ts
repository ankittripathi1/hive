import type { ContextUsage } from "@shared/bee";

export const CONTEXT_CELLS = 216;

// Providers can briefly omit usage while a session starts or switches models.
export function contextMeter(context?: ContextUsage) {
  if (!context || !Number.isFinite(context.used) || !Number.isFinite(context.window) || context.window <= 0 || context.used < 0) return undefined;
  const fraction = Math.min(1, context.used / context.window);
  return {
    used: context.used,
    limit: context.window,
    remaining: Math.max(0, context.window - context.used),
    percent: Math.round(fraction * 100),
    filled: Math.round(fraction * CONTEXT_CELLS),
  };
}
