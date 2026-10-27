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

// Reserve cells are separate from occupied cells. Deferred schemas are listed
// for inspection but never drawn as if they occupy the context window.
export function contextField(context?: ContextUsage) {
  const meter = contextMeter(context);
  const parts = (context?.categories ?? []).filter((part) => Number.isFinite(part.tokens) && part.tokens > 0);
  const cells: (number | null)[] = Array(CONTEXT_CELLS).fill(null);
  if (!meter) return { parts: [], cells };
  let used = parts.filter((part) => part.kind === "used").reduce((sum, part) => sum + part.tokens, 0);
  if (used < meter.used) {
    parts.push({ name: used ? "Other session context" : "Session context", tokens: meter.used - used, kind: "used" });
    used = meter.used;
  }
  const reserve = parts.filter((part) => part.kind === "buffer").reduce((sum, part) => sum + part.tokens, 0);
  if (!parts.some((part) => part.kind === "free")) parts.push({ name: "Available space", tokens: Math.max(0, meter.remaining - reserve), kind: "free" });
  let usedEnd = 0;
  let reserveEnd = meter.filled;
  parts.forEach((part, index) => {
    if (part.kind === "used" && used > 0) {
      const start = Math.round(usedEnd);
      usedEnd += part.tokens / used * meter.filled;
      cells.fill(index, start, Math.min(CONTEXT_CELLS, Math.round(usedEnd)));
    } else if (part.kind === "buffer") {
      const start = Math.round(reserveEnd);
      reserveEnd += part.tokens / meter.limit * CONTEXT_CELLS;
      cells.fill(index, Math.min(CONTEXT_CELLS, start), Math.min(CONTEXT_CELLS, Math.round(reserveEnd)));
    }
  });
  return { parts, cells };
}
