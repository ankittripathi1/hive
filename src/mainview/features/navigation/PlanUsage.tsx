import { useState } from "react";
import { Popover } from "radix-ui";
import { ChevronRight, Gauge, RefreshCw } from "lucide-react";
import type { PlanLimits } from "@shared/bee";
import { PROVIDER_NAMES } from "@shared/bee";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { rpc } from "@/rpc";
import { cn } from "@/shared/utils";
import { SidebarTooltip } from "@/shared/ui/sidebar-tooltip";
import { Button } from "@/shared/ui/button";

// Fixed sidebar footprint. Provider details scroll inside an on-demand panel.
export function PlanUsage({ limits, collapsed = false }: { limits: PlanLimits[]; collapsed?: boolean }) {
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
      <SidebarTooltip label={high ? "Plan usage · Near limit" : "Plan usage"} enabled={collapsed}>
        <Popover.Trigger asChild>
          <button type="button" aria-label={high ? "Plan usage · Near limit" : "Plan usage"} className={cn("relative flex items-center rounded-md text-[0.8125rem] text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-sidebar-accent", collapsed ? "mx-auto size-8 justify-center" : "h-8 w-full gap-2 px-2")}>
            <Gauge className={cn("size-4", high ? "text-destructive" : "text-muted-foreground")} />
            {!collapsed && <>
              <span className="min-w-0 flex-1 truncate text-left">Plan usage</span>
              {high && <span className="text-[0.625rem] text-destructive">Near limit</span>}
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            </>}
          </button>
        </Popover.Trigger>
      </SidebarTooltip>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="end"
          sideOffset={12}
          className="hive-picker-card z-50 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-popover text-popover-foreground outline-none"
        >
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <div><h2 className="text-sm font-medium">Plan usage</h2><p className="mt-1 text-[11px] text-muted-foreground">Your connected provider limits</p></div>
            <Button variant="quiet" size="icon-sm" aria-label="Refresh plan usage" disabled={busy} onClick={refresh}>
              <RefreshCw
                className={cn("size-4", busy && "animate-spin motion-reduce:animate-none")}
              />
            </Button>
          </div>
          <div className="max-h-[min(26rem,65vh)] space-y-3 overflow-y-auto p-3">
            {limits.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No usage data yet. Refresh to check connected providers.
              </p>
            )}
            {limits.map((l) => (
              <section key={l.provider} className="space-y-4 rounded-xl bg-muted/30 p-3">
                <h3 className="flex items-center gap-2 text-[13px] font-medium"><span className="grid size-7 place-items-center rounded-lg bg-background/60"><ProviderIcon provider={l.provider} className="size-4" /></span>{PROVIDER_NAMES[l.provider]}</h3>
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
          <p className="hive-session-tray px-4 py-3 text-[11px] leading-5 text-muted-foreground">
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
