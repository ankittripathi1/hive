import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { PlanLimits } from "@shared/bee";
import { PROVIDER_NAMES } from "@shared/bee";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { rpc } from "@/rpc";
import { cn } from "@/shared/utils";
import { Button } from "@/shared/ui/button";

// The usage page shares the live provider limits already loaded by the app.
export function PlanUsagePage({ limits }: { limits: PlanLimits[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function refresh() {
    setBusy(true);
    setError(false);
    try {
      await rpc.request.refreshLimits({});
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main aria-label="Plan usage" className="hive-view min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-6 py-8 sm:px-10">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div><h1 className="text-xl font-semibold tracking-tight">Plan usage</h1><p className="mt-2 text-sm text-muted-foreground">Your connected provider limits. Account usage across apps, not just Hive.</p></div>
          <Button variant="quiet" size="icon-sm" aria-label="Refresh plan usage" title="Refresh plan usage" disabled={busy} onClick={refresh}>
            <RefreshCw
              className={cn("size-4", busy && "animate-spin motion-reduce:animate-none")}
            />
          </Button>
        </header>
        <div className="space-y-4">
          {limits.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No usage data yet. Refresh to check connected providers.
            </p>
          )}
          {limits.map((l) => (
            <section key={l.provider} className="space-y-5 rounded-xl bg-muted/30 p-5">
              <h2 className="flex items-center gap-2 text-sm font-medium"><span className="grid size-7 place-items-center rounded-lg bg-background/60"><ProviderIcon provider={l.provider} className="size-4" /></span>{PROVIDER_NAMES[l.provider]}</h2>
              <Meter
                provider={l.provider}
                label="5 hours"
                value={l.fiveHour}
                reset={l.fiveHourResetsAt}
              />
              <Meter
                provider={l.provider}
                label="7 days"
                value={l.sevenDay}
                reset={l.sevenDayResetsAt}
              />
            </section>
          ))}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              Couldn’t refresh usage. Please try again.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
function Meter({
  provider,
  label,
  value,
  reset,
}: {
  provider: string;
  label: string;
  value: number;
  reset?: number;
}) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex justify-between text-muted-foreground">
        <span>{label}</span>
        <span className="text-foreground tabular-nums">{percent}%</span>
      </div>
      <div
        role="meter"
        aria-label={`${provider} ${label} usage`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="hive-usage-meter h-2 overflow-hidden rounded-full bg-background/70"
      >
        <div
          className={cn("h-full origin-left rounded-full motion-safe:transition-transform motion-safe:duration-200", percent >= 80 ? "bg-destructive" : "bg-primary")}
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      {reset && (
        <p className="text-muted-foreground">
          Resets{" "}
          {new Date(reset).toLocaleString([], {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      )}
    </div>
  );
}
