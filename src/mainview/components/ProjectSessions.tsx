import { forwardRef, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Code,
  Crown,
  Download,
  GitBranch,
  MoreHorizontal,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTerminalSessions } from "@/hooks/useTerminalSessions";
import { cn } from "@/lib/utils";
import type { Bee, Project, ProviderInfo } from "../../shared/bee";
import { modelName, timeAgo } from "../lib/format";
import { rpc } from "../rpc";
import { newDraft, type Selection } from "../view";
import { ProviderIcon } from "./ProviderIcon";
import { StatusDot } from "./StatusDot";

type Props = {
  path: string; // the project folder
  bees: Bee[]; // the project's worker bees
  selected: Selection | null; // the open session, highlighted in the list
  showArchived: boolean;
  providers: ProviderInfo[]; // for the model names on the cards
  branch: string | null; // the project folder's branch
  onOpen: (selection: Selection) => void;
};

// A project's sessions as cards, newest first. The ones the Queen started
// fold under one "Queen workers" row. Archived sessions show only when asked
// for, or while one is open. Hovering a card shows its "..." menu.
export function ProjectSessions({ path, bees, selected, showArchived, providers, branch, onOpen }: Props) {
  useNow(30_000); // keeps the "5m" labels fresh
  const [queenExpanded, setQueenExpanded] = useStoredSet("hive.expandedQueenWorkers");
  const queenOpen = queenExpanded.has(path);

  const sorted = [...bees].sort((a, b) => b.updatedAt - a.updatedAt);
  const visible = sorted.filter((b) => !b.archived || showArchived || (selected?.kind === "bee" && selected.beeId === b.id));
  const userBees = visible.filter((b) => b.startedBy !== "queen");
  const queenBees = visible.filter((b) => b.startedBy === "queen");
  const activeId = selected?.kind === "bee" ? selected.beeId : null;
  const shownQueenBees = queenOpen ? queenBees : queenBees.filter((b) => b.id === activeId);
  const queenWorking = queenBees.find((b) => b.busy || b.permissionRequests.length > 0);

  return (
    <div>
      {visible.length === 0 && (
        <button
          className="w-full px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
          onClick={() => onOpen(newDraft(path))}
        >
          No sessions yet. Start one
        </button>
      )}
      <SessionList
        bees={userBees}
        activeId={activeId}
        providers={providers}
        branch={branch}
        onOpen={(beeId) => onOpen({ kind: "bee", beeId })}
      />
      {queenBees.length > 0 && (
        <div className="mt-1">
          <button
            className="mb-1 flex h-7 w-full items-center gap-1.5 rounded-md pr-2 pl-3 text-left text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            aria-expanded={queenOpen}
            onClick={() => setQueenExpanded(path, !queenOpen)}
          >
            <ChevronRight className={cn("size-3 shrink-0", queenOpen && "rotate-90")} />
            <Crown className="size-3 shrink-0 text-primary" />
            <span className="flex-1">Queen workers</span>
            <span className="tabular-nums">{queenBees.length}</span>
            {!queenOpen && queenWorking && <StatusDot bee={queenWorking} />}
          </button>
          <SessionList
            bees={shownQueenBees}
            activeId={activeId}
            providers={providers}
            branch={branch}
            onOpen={(beeId) => onOpen({ kind: "bee", beeId })}
          />
        </div>
      )}
    </div>
  );
}

// How many sessions a list shows before "Show more".
const SHOWN = 6;

type ListProps = {
  bees: Bee[];
  activeId: string | null;
  providers: ProviderInfo[];
  branch: string | null;
  onOpen: (beeId: string) => void;
};

// Each origin gets its own limit, so Queen activity can't crowd out user sessions.
function SessionList({ bees, activeId, providers, branch, onOpen }: ListProps) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? [...bees] : bees.slice(0, SHOWN);
  const selectedBee = bees.find((b) => b.id === activeId);
  if (selectedBee && !shown.includes(selectedBee)) shown.push(selectedBee);
  const hiddenCount = bees.length - shown.length;
  return (
    <>
      <div className="flex flex-col gap-1">
        {shown.map((bee) => (
          <SessionCard
            key={bee.id}
            bee={bee}
            active={bee.id === activeId}
            model={modelName(providers, bee.provider, bee.model)}
            branch={branch}
            onClick={() => onOpen(bee.id)}
          />
        ))}
      </div>
      {bees.length > SHOWN && (
        <button className="flex h-7 items-center gap-1 rounded px-3 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setShowAll((s) => !s)}>
          {showAll ? "Show less" : `Show ${hiddenCount} more`}
        </button>
      )}
    </>
  );
}

type MenuProps = {
  project: Project;
  archivedCount: number;
  showArchived: boolean;
  onToggleArchived: () => void;
  onOpen: (selection: Selection) => void;
  onRemove: () => void;
};

// The project's "..." menu. Terminal sessions load only while it's open.
export function ProjectMenu({ project, archivedCount, showArchived, onToggleArchived, onOpen, onRemove }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const terminal = useTerminalSessions(open ? project.path : null);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <IconButton title="More">
          <MoreHorizontal />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onClick={stop}>
        <DropdownMenuItem onSelect={() => rpc.request.openInEditor({ path: project.path })}>
          <Code />
          Open in editor
        </DropdownMenuItem>
        {terminal.length > 0 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Terminal />
              Continue from the terminal
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-72 overflow-y-auto" onClick={stop}>
              {terminal.map((s) => (
                <DropdownMenuItem
                  key={s.sessionId}
                  title="Your next message continues this session."
                  disabled={opening !== null}
                  onSelect={async (event) => {
                    event.preventDefault();
                    setOpening(s.sessionId);
                    setError(null);
                    try {
                      const bee = await rpc.request.openTerminalSession({ cwd: project.path, ...s });
                      onOpen({ kind: "bee", beeId: bee.id });
                      setOpen(false);
                    } catch {
                      setError("Couldn't open this session. Try again.");
                    } finally {
                      setOpening(null);
                    }
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{opening === s.sessionId ? "Opening…" : s.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeAgo(s.updatedAt)}</span>
                </DropdownMenuItem>
              ))}
              {error && <p role="alert" className="px-2 py-1.5 text-xs text-destructive">{error}</p>}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {archivedCount > 0 && (
          <DropdownMenuItem onSelect={onToggleArchived}>
            <Archive />
            {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={onRemove}>
          <X />
          Remove from Hive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type CardProps = {
  bee: Bee;
  active: boolean;
  model: string; // the model's display name
  branch: string | null; // the project's branch, for sessions in the main folder
  onClick: () => void;
};

// One session as a card: the model it runs on and its age (or a status mark
// while it works or needs you), then its title, then the branch it works on.
// On hover the age makes way for a "..." menu with Export, Archive and Delete.
function SessionCard({ bee, active, model, branch, onClick }: CardProps) {
  const [armed, setArmed] = useState(false); // Delete was clicked once
  const attention = bee.busy || bee.permissionRequests.length > 0;
  const where = bee.worktree?.branch ?? branch;

  return (
    <div
      className={cn(
        "group/row relative rounded-lg px-3 py-3 transition-colors",
        active ? "bg-sidebar-accent ring-1 ring-inset ring-primary/25" : "hover:bg-sidebar-accent/50",
        bee.archived && "opacity-60",
      )}
    >
      {/* The whole card is one button; the text on top lets clicks through. */}
      <button
        title={`${bee.title}, ${bee.startedBy === "queen" ? "started by Queen Bee" : "started by you"}, ${bee.worktree ? `on branch ${bee.worktree.branch}` : "in the main folder"}`}
        aria-label={bee.title}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
      />
      <div className="pointer-events-none relative flex h-5 items-center gap-1.5 text-xs text-muted-foreground">
        <ProviderIcon provider={bee.provider} className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate">{model}</span>
        <span className="ml-auto shrink-0 group-hover/row:hidden group-focus-within/row:hidden group-has-[[data-state=open]]/row:hidden">
          {attention ? <StatusDot bee={bee} /> : <span className="tabular-nums">{timeAgo(bee.updatedAt)}</span>}
        </span>
      </div>
      <div className={cn("pointer-events-none relative mt-0.5 truncate text-sm font-medium", active ? "text-foreground" : "text-foreground/85")}>
        {bee.title}
      </div>
      {where && (
        <div className="pointer-events-none relative mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          <GitBranch className="size-3 shrink-0" />
          <span className="truncate">{where}</span>
        </div>
      )}
      <span className="absolute top-1.5 right-1.5 hidden group-hover/row:flex group-focus-within/row:flex has-[[data-state=open]]:flex">
        <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
          <DropdownMenuTrigger asChild>
            <IconButton title="More">
              <MoreHorizontal />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onClick={stop}>
            <DropdownMenuItem onSelect={() => rpc.request.exportBee({ beeId: bee.id })}>
              <Download />
              Export transcript
            </DropdownMenuItem>
            {bee.archived ? (
              <DropdownMenuItem onSelect={() => rpc.request.unarchiveBee({ beeId: bee.id })}>
                <ArchiveRestore />
                Unarchive
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => rpc.request.archiveBee({ beeId: bee.id })}>
                <Archive />
                Archive
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {/* Deleting can't be undone, so the first click only asks again. */}
            <DropdownMenuItem
              destructive
              onSelect={(e) => {
                if (armed) return rpc.request.deleteBee({ beeId: bee.id });
                e.preventDefault();
                setArmed(true);
              }}
            >
              <Trash2 />
              {armed ? (bee.worktree ? "Delete with its branch?" : "Delete for good?") : "Delete"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}

// React passes clicks from a menu (a portal) up to the row it sits in.
// The menus stop them, so picking an item doesn't also open the row.
const stop = (e: React.MouseEvent) => e.stopPropagation();

// A tiny icon button inside a row. It stops the click so the row doesn't open
// too. It forwards its ref, so a menu can use it as its trigger and anchor.
export const IconButton = forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(function IconButton(
  { title, onClick, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      title={title}
      aria-label={title}
      className="grid size-6 place-items-center rounded text-muted-foreground hover:bg-background/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

// A set of strings kept in localStorage under `key`. Returns the set and a
// function that adds (true) or removes (false) one value.
function useStoredSet(key: string): [Set<string>, (value: string, on: boolean) => void] {
  const [set, setSet] = useState(() => new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]")));
  function change(value: string, on: boolean) {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    localStorage.setItem(key, JSON.stringify([...next]));
    setSet(next);
  }
  return [set, change];
}

// Re-renders the component every `ms`, for labels that depend on the time.
function useNow(ms: number) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
