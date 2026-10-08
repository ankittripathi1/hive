import { emptyUsage, type Bee } from "../../shared/bee";

// Whole-session numbers for the current bee: tokens, cache, cost and plan limits.
export function StatsBar({ bee }: { bee?: Bee }) {
  const usage = bee?.usage ?? emptyUsage;
  const totalIn = usage.input + usage.cacheRead + usage.cacheWrite;
  const hit = totalIn ? Math.round((usage.cacheRead / totalIn) * 100) : 0;

  return (
    <div className="flex gap-6 border-b px-3 py-2 text-xs text-muted-foreground tabular-nums">
      <Stat label="in" value={usage.input} />
      <Stat label="out" value={usage.output} />
      <Stat label="cache read" value={usage.cacheRead} />
      <Stat label="cache write" value={usage.cacheWrite} />
      <Stat label="hit" value={`${hit}%`} />
      <Stat label="cost" value={`$${(bee?.costUsd ?? 0).toFixed(4)}`} />
      {bee?.limits && (
        <>
          <Stat label="5h" value={`${Math.round(bee.limits.fiveHour * 100)}%`} />
          <Stat label="7d" value={`${Math.round(bee.limits.sevenDay * 100)}%`} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <span>
      {label} <span className="text-foreground">{value.toLocaleString()}</span>
    </span>
  );
}
