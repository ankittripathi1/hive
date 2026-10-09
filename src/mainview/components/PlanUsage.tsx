import { useState } from "react";
import { Popover } from "radix-ui";
import { ChevronRight, Gauge, RefreshCw } from "lucide-react";
import type { PlanLimits } from "../../shared/bee";
import { rpc } from "../rpc";
import { cn } from "@/lib/utils";

// Fixed sidebar footprint. Provider details scroll inside an on-demand panel.
export function PlanUsage({ limits }: { limits: PlanLimits[] }) {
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
  const high = limits.some((l) => l.fiveHour >= 0.8 || l.sevenDay >= 0.8);
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
          <Gauge className="size-4 text-muted-foreground" />
          <span className="flex-1 text-left">Plan usage</span>
          {high && <span className="text-xs text-destructive">Near limit</span>}
          <ChevronRight className="size-3.5 text-muted-foreground" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="end"
          sideOffset={12}
          className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-medium">Plan usage</h2>
            <button
              aria-label="Refresh plan usage"
              disabled={busy}
              onClick={refresh}
              className="rounded-md p-1.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw
                className={cn("size-4", busy && "animate-spin motion-reduce:animate-none")}
              />
            </button>
          </div>
          <div className="max-h-[min(26rem,65vh)] space-y-5 overflow-y-auto p-4">
            {limits.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No usage data yet. Refresh to check connected providers.
              </p>
            )}
            {limits.map((l) => (
              <section key={l.provider} className="space-y-3">
                <h3 className="text-sm font-medium capitalize">{l.provider}</h3>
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
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">
            Account usage across apps, not just Hive.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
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
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full", percent >= 80 ? "bg-destructive" : "bg-primary")}
          style={{ width: `${percent}%` }}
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
