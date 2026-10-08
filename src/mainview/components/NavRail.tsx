import { useState } from "react";
import { Crown, FileText, Folder, NotebookPen, Plus, RefreshCw, Settings, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bee, PlanLimits, Project } from "../../shared/bee";
import type { View } from "../view";
import { rpc } from "../rpc";
import { StatusDot } from "./StatusDot";

type Props = {
  view: View;
  onView: (view: View) => void;
  queen?: Bee;
  projects: Project[];
  bees: Bee[];
  limits: PlanLimits[];
  onAddProject: () => void;
  onRemoveProject: (path: string) => void;
};

// The left column: the Queen, notes and docs, the user's projects, and at
// the bottom the plan limits and settings. The top strip is where the window
// is dragged from, with room for the traffic lights.
export function NavRail({ view, onView, queen, projects, bees, limits, onAddProject, onRemoveProject }: Props) {
  return (
    <nav className="flex w-56 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="electrobun-webkit-app-region-drag shrink-0 px-4 pt-11 pb-3">
        <div className="flex items-center gap-2.5">
          <HiveMark />
          <span className="font-heading text-xl font-semibold tracking-tight">Hive</span>
        </div>
      </div>

      <div className="space-y-0.5 px-2">
        <NavItem active={view.kind === "queen"} onClick={() => onView({ kind: "queen" })}>
          <Crown className="size-4 text-primary" />
          <span className="flex-1">Queen</span>
          {queen && <StatusDot bee={queen} />}
        </NavItem>
        <NavItem active={view.kind === "notes"} onClick={() => onView({ kind: "notes" })}>
          <NotebookPen className="size-4 text-muted-foreground" />
          <span className="flex-1">Notes</span>
        </NavItem>
        <NavItem active={view.kind === "docs"} onClick={() => onView({ kind: "docs" })}>
          <FileText className="size-4 text-muted-foreground" />
          <span className="flex-1">Docs</span>
        </NavItem>
      </div>

      <div className="mt-5 flex items-center justify-between px-4 pb-1">
        <span className="text-[11px] font-medium tracking-widest text-muted-foreground uppercase">Projects</span>
        <button className="text-muted-foreground hover:text-foreground" title="Add a project folder" onClick={onAddProject}>
          <Plus className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2">
        {projects.length === 0 && (
          <button className="w-full px-2 py-2 text-left text-sm text-muted-foreground hover:text-foreground" onClick={onAddProject}>
            Add a project folder
          </button>
        )}
        {projects.map((p) => {
          const active = bees.filter((b) => b.role === "worker" && !b.archived && b.cwd === p.path);
          const working = active.filter((b) => b.busy || b.permissionRequests.length > 0);
          return (
            <NavItem
              key={p.path}
              className="group"
              active={view.kind === "project" && view.path === p.path}
              onClick={() => onView({ kind: "project", path: p.path })}
              title={p.path}
            >
              <Folder className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {working.length > 0 && <StatusDot bee={working[0]} />}
              <span
                role="button"
                className="hidden text-muted-foreground group-hover:block hover:text-foreground"
                title="Remove from Hive (the folder stays)"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveProject(p.path);
                }}
              >
                <X className="size-3.5" />
              </span>
            </NavItem>
          );
        })}
      </div>

      <div className="space-y-2 border-t px-2 pt-2 pb-3">
        {limits.length > 0 && <RefreshLimits />}
        {limits.map((l) => (
          <PlanMeter key={l.provider} limits={l} />
        ))}
        <NavItem active={view.kind === "settings"} onClick={() => onView({ kind: "settings" })}>
          <Settings className="size-4 text-muted-foreground" />
          <span className="flex-1">Settings</span>
        </NavItem>
      </div>
    </nav>
  );
}

// Hive's logo: a honey hexagon with a small hole, like one cell of a comb.
function HiveMark() {
  return (
    <span className="hex grid h-6 w-[22px] place-items-center bg-primary">
      <span className="hex h-2.5 w-[9px] bg-sidebar" />
    </span>
  );
}

type NavItemProps = {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
};

// One row in the nav rail. The active row is highlighted.
function NavItem({ active, onClick, children, className, title }: NavItemProps) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-sidebar-accent",
        active && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[0_1px_0_var(--border)]",
        className,
      )}
    >
      {children}
    </button>
  );
}

// A small "Plan use" label with a button that asks the providers right now.
function RefreshLimits() {
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    await rpc.request.refreshLimits({}).finally(() => setBusy(false));
  }
  return (
    <div className="flex items-center justify-between px-2 text-xs text-muted-foreground">
      <span className="text-[11px] font-medium tracking-widest uppercase">Plan use</span>
      <button className="hover:text-foreground" title="Check plan use now" disabled={busy} onClick={refresh}>
        <RefreshCw className={cn("size-3", busy && "animate-spin")} />
      </button>
    </div>
  );
}

// A provider's plan use as two thin bars: the 5-hour and the 7-day window.
function PlanMeter({ limits }: { limits: PlanLimits }) {
  const label = limits.provider === "claude" ? "Claude" : "Codex";
  return (
    <div className="px-2 text-xs text-muted-foreground" title="Share of your plan used in each window">
      <div className="mb-1 text-foreground/80">{label} plan</div>
      <Bar label="5h" value={limits.fiveHour} resetsAt={limits.fiveHourResetsAt} />
      <Bar label="7d" value={limits.sevenDay} resetsAt={limits.sevenDayResetsAt} />
    </div>
  );
}

// One labelled usage bar. Turns red above 80%. Hovering shows when it resets.
function Bar({ label, value, resetsAt }: { label: string; value: number; resetsAt?: number }) {
  const percent = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2 tabular-nums" title={resetsAt ? `Resets ${resetLabel(resetsAt)}` : undefined}>
      <span className="w-5">{label}</span>
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", percent > 80 ? "bg-destructive" : "bg-primary/80")}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-8 text-right">{percent}%</span>
    </div>
  );
}

// When a window resets, in words: "10:00 PM" today, or "Wed 12:30 PM".
function resetLabel(ms: number): string {
  const date = new Date(ms);
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const today = date.toDateString() === new Date().toDateString();
  return today ? `at ${time}` : `${date.toLocaleDateString([], { weekday: "short" })} ${time}`;
}
