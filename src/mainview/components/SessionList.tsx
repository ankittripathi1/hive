import { useEffect, useState } from "react";
import { Archive, Crown, GitBranch, Plus, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Bee, ProviderInfo, TerminalSession } from "../../shared/bee";
import { modelName, timeAgo } from "../lib/format";
import type { Selection } from "../view";
import { StatusDot } from "./StatusDot";

type Props = {
  title: string;
  subtitle?: string;
  bees: Bee[]; // already filtered to what this column shows
  providers: ProviderInfo[];
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
  onNew?: () => void; // shows a "New session" button when set
  emptyText: string;
  showProject?: boolean; // name each bee's project, for lists across projects
  terminal?: TerminalSession[]; // Claude sessions run outside Hive in this project
  onOpenTerminal?: (session: TerminalSession) => void;
};

// The middle column: a list of session cards, newest first. Used for one
// project's sessions, and for the Queen's overview of all running bees.
// Archived bees, and sessions the user ran with `claude` in a terminal, sit
// behind toggles at the bottom.
export function SessionList({
  title,
  subtitle,
  bees,
  providers,
  selection,
  onSelect,
  onNew,
  emptyText,
  showProject,
  terminal = [],
  onOpenTerminal,
}: Props) {
  useNow(30_000); // keeps the "5m ago" labels fresh
  const [showArchived, setShowArchived] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const sorted = [...bees].sort((a, b) => b.updatedAt - a.updatedAt);
  const active = sorted.filter((b) => !b.archived);
  const archived = sorted.filter((b) => b.archived);

  return (
    <section className="flex w-72 shrink-0 flex-col border-r bg-sidebar/50">
      <header className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-heading text-[15px] font-semibold">{title}</div>
          {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {onNew && (
          <Button size="icon-sm" variant="ghost" className="electrobun-webkit-app-region-no-drag" title="New session" onClick={onNew}>
            <Plus />
          </Button>
        )}
      </header>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {active.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>}
        {[...active, ...(showArchived ? archived : [])].map((bee) => (
          <SessionCard
            key={bee.id}
            bee={bee}
            providers={providers}
            showProject={showProject}
            active={selection?.kind === "bee" && selection.beeId === bee.id}
            onClick={() => onSelect({ kind: "bee", beeId: bee.id })}
          />
        ))}
      </div>
      {terminal.length > 0 && (
        <div className="max-h-[40%] overflow-y-auto border-t">
          <button
            className="flex w-full items-center gap-2 px-4 py-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setShowTerminal((s) => !s)}
          >
            <Terminal className="size-3.5" />
            {showTerminal ? "Hide terminal sessions" : `From the terminal (${terminal.length})`}
          </button>
          {showTerminal &&
            terminal.map((s) => (
              <button
                key={s.sessionId}
                className="w-full space-y-0.5 px-4 py-1.5 text-left hover:bg-muted/60"
                title="Open in Hive. Your next message continues this session."
                onClick={() => onOpenTerminal?.(s)}
              >
                <div className="truncate text-sm">{s.title}</div>
                <div className="text-xs text-muted-foreground">{timeAgo(s.updatedAt)} ago</div>
              </button>
            ))}
        </div>
      )}
      {archived.length > 0 && (
        <button
          className="flex items-center gap-2 border-t px-4 py-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setShowArchived((s) => !s)}
        >
          <Archive className="size-3.5" />
          {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
        </button>
      )}
    </section>
  );
}

type CardProps = {
  bee: Bee;
  providers: ProviderInfo[];
  active: boolean;
  showProject?: boolean;
  onClick: () => void;
};

// One session: model and age on top, the title, then where it works (its
// branch, or the main folder). A crown marks bees the Queen started.
function SessionCard({ bee, providers, active, showProject, onClick }: CardProps) {
  const project = bee.cwd.split("/").pop();
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full space-y-1 rounded-xl border border-transparent px-3 py-2.5 text-left hover:bg-card/70",
        active && "border-border bg-card shadow-[0_6px_18px_-10px_rgba(120,80,20,0.4)] hover:bg-card",
        bee.archived && "opacity-60",
      )}
    >
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <StatusDot bee={bee} />
        <span className="truncate">{modelName(providers, bee.provider, bee.model)}</span>
        {bee.startedBy === "queen" && <Crown className="size-3 shrink-0 text-primary/70" aria-label="Started by the Queen" />}
        <span className="ml-auto shrink-0 tabular-nums">{timeAgo(bee.updatedAt)}</span>
      </div>
      <div className="truncate text-sm font-medium">{bee.title}</div>
      <div className="flex items-center gap-1 truncate text-xs text-muted-foreground">
        <GitBranch className="size-3 shrink-0" />
        <span className="truncate">
          {showProject ? `${project} · ` : ""}
          {bee.worktree ? bee.worktree.branch : "main folder"}
        </span>
      </div>
    </button>
  );
}

// Re-renders the component every `ms`, for labels that depend on the time.
function useNow(ms: number) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
