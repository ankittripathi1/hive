import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Code,
  Crown,
  Download,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Plus,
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
import type { Bee, Project } from "../../shared/bee";
import { timeAgo } from "../lib/format";
import { rpc } from "../rpc";
import type { Selection } from "../view";
import { StatusDot } from "./StatusDot";

type Props = {
  projects: Project[];
  workers: Bee[]; // every worker bee, in all projects
  activePath: string | null; // the project showing in the main area, if any
  selection: Selection | null; // what's open in that project
  onOpen: (path: string, selection: Selection) => void;
  onRemoveProject: (path: string) => void;
};

// The projects as a tree: each project folds open to show its sessions,
// newest first. Hovering a project shows + (new session) and a "..." menu.
// Hovering a session shows its own "..." menu. Which projects are folded
// is remembered across restarts.
export function ProjectTree({ projects, workers, activePath, selection, onOpen, onRemoveProject }: Props) {
  useNow(30_000); // keeps the "5m" labels fresh
  const [collapsed, setCollapsed] = useStoredSet("hive.collapsedProjects");
  const [queenExpanded, setQueenExpanded] = useStoredSet("hive.expandedQueenWorkers");

  return (
    <div className="space-y-1">
      {projects.map((p) => (
        <ProjectGroup
          key={p.path}
          project={p}
          bees={workers.filter((b) => b.cwd === p.path)}
          open={!collapsed.has(p.path)}
          onToggle={() => setCollapsed(p.path, !collapsed.has(p.path))}
          selected={activePath === p.path ? selection : null}
          onOpen={(s) => onOpen(p.path, s)}
          onRemove={() => onRemoveProject(p.path)}
          queenOpen={queenExpanded.has(p.path)}
          onToggleQueen={() => setQueenExpanded(p.path, !queenExpanded.has(p.path))}
        />
      ))}
    </div>
  );
}

// How many sessions a project shows before "Show more".
const SHOWN = 6;

type GroupProps = {
  project: Project;
  bees: Bee[];
  open: boolean;
  onToggle: () => void;
  selected: Selection | null; // set when this project is the one showing
  onOpen: (selection: Selection) => void;
  onRemove: () => void;
  queenOpen: boolean;
  onToggleQueen: () => void;
};

// One project row and, when open, its sessions under it on a hook rail.
function ProjectGroup({ project, bees, open, onToggle, selected, onOpen, onRemove, queenOpen, onToggleQueen }: GroupProps) {
  const [showArchived, setShowArchived] = useState(false);

  const sorted = [...bees].sort((a, b) => b.updatedAt - a.updatedAt);
  const active = sorted.filter((b) => !b.archived);
  const archived = sorted.filter((b) => b.archived);
  const visible = sorted.filter((b) => !b.archived || showArchived || (selected?.kind === "bee" && selected.beeId === b.id));
  const userBees = visible.filter((b) => b.startedBy !== "queen");
  const queenBees = visible.filter((b) => b.startedBy === "queen");
  const activeId = selected?.kind === "bee" ? selected.beeId : null;
  const shownQueenBees = queenOpen ? queenBees : queenBees.filter((b) => b.id === activeId);
  const queenWorking = queenBees.find((b) => b.busy || b.permissionRequests.length > 0);
  const working = active.find((b) => b.busy || b.permissionRequests.length > 0);
  const FolderIcon = open ? FolderOpen : Folder;

  return (
    <div>
      <div className={cn("group/row flex h-8 items-center rounded-md pr-1 hover:bg-sidebar-accent", selected?.kind === "new" && "bg-sidebar-accent")}>
        <button
          title={project.path}
          aria-expanded={open}
          onClick={onToggle}
          className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{project.name}</span>
          {!open && working && <StatusDot bee={working} />}
        </button>
        <span className="hidden items-center gap-0.5 group-hover/row:flex group-focus-within/row:flex has-[[data-state=open]]:flex">
          <IconButton title="New session" onClick={() => onOpen({ kind: "new", cwd: project.path })}>
            <Plus />
          </IconButton>
          <ProjectMenu
            project={project}
            archivedCount={archived.length}
            showArchived={showArchived}
            onToggleArchived={() => setShowArchived((s) => !s)}
            onOpen={onOpen}
            onRemove={onRemove}
          />
        </span>
      </div>

      {open && (
        <div className="ml-[15px]">
          {visible.length === 0 && (
            <button
              className="w-full py-1 pl-5 text-left text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onOpen({ kind: "new", cwd: project.path })}
            >
              No sessions yet. Start one
            </button>
          )}
          <SessionList
            bees={userBees}
            activeId={activeId}
            onOpen={(beeId) => onOpen({ kind: "bee", beeId })}
          />
          {queenBees.length > 0 && (
            <div className="mt-1">
              <button
                className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 pl-3 text-left text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                aria-expanded={queenOpen}
                onClick={onToggleQueen}
              >
                <ChevronRight className={cn("size-3 shrink-0", queenOpen && "rotate-90")} />
                <Crown className="size-3 shrink-0 text-primary" />
                <span className="flex-1">Queen workers</span>
                <span className="tabular-nums">{queenBees.length}</span>
                {!queenOpen && queenWorking && <StatusDot bee={queenWorking} />}
              </button>
              <SessionList bees={shownQueenBees} activeId={activeId} onOpen={(beeId) => onOpen({ kind: "bee", beeId })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Each origin gets its own limit, so Queen activity can't crowd out user sessions.
function SessionList({ bees, activeId, onOpen }: HookListProps) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? [...bees] : bees.slice(0, SHOWN);
  const selectedBee = bees.find((b) => b.id === activeId);
  if (selectedBee && !shown.includes(selectedBee)) shown.push(selectedBee);
  const hiddenCount = bees.length - shown.length;
  return (
    <>
      <HookList bees={shown} activeId={activeId} onOpen={onOpen} />
      {bees.length > SHOWN && (
        <button className="flex h-7 items-center gap-1 rounded px-5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setShowAll((s) => !s)}>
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
function ProjectMenu({ project, archivedCount, showArchived, onToggleArchived, onOpen, onRemove }: MenuProps) {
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

// Where the hook's curve starts above a row's middle, in px.
const CORNER = 6;
// A spring-like ease, so the rail overshoots a little when it moves.
const EASE = "cubic-bezier(0.34, 1.4, 0.64, 1)";

type HookListProps = { bees: Bee[]; activeId: string | null; onOpen: (beeId: string) => void };

// A project's sessions with a "hook" rail on the left: a solid line from the
// top of the list down to the open session, curving into its row. Hovering
// another row draws a dimmer rail to it. Based on RareUI's Hook Sidebar.
function HookList({ bees, activeId, onOpen }: HookListProps) {
  const list = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const [centers, setCenters] = useState<number[]>([]);
  const [hover, setHover] = useState<number | null>(null);

  // Measures the middle of every row, again whenever the list changes size.
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => setCenters(rows.current.map((r) => (r ? r.offsetTop + r.offsetHeight / 2 : 0)));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [bees.length]);

  const activeIndex = bees.findIndex((b) => b.id === activeId);
  const activeY = activeIndex < 0 ? null : (centers[activeIndex] ?? null);
  const hoverY = hover === null || hover === activeIndex ? null : (centers[hover] ?? null);
  // Above the open row the accent rail already covers the line, so the hover
  // rail draws only its corner.
  const hoverFrom = activeY !== null && hoverY !== null && hoverY <= activeY ? hoverY - CORNER : (activeY ?? 0);

  return (
    <div ref={list} className="relative flex flex-col gap-0.5" onMouseLeave={() => setHover(null)} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setHover(null);
    }}>
      <Rail from={hoverFrom} y={hoverY} className="text-foreground/25" />
      <Rail from={0} y={activeY} className="text-primary" />
      {bees.map((bee, i) => (
        <SessionRow
          key={bee.id}
          rowRef={(el) => {
            rows.current[i] = el;
          }}
          bee={bee}
          active={i === activeIndex}
          onHover={() => setHover(i)}
          onClick={() => onOpen(bee.id)}
        />
      ))}
    </div>
  );
}

// One rail: a solid vertical line from `from` to just above `y`, then a
// rounded corner into the row at `y`. Hidden while `y` is null.
function Rail({ from, y, className }: { from: number; y: number | null; className: string }) {
  const end = y ?? from;
  const move = `top 0.35s ${EASE}, height 0.35s ${EASE}`;
  return (
    <span
      aria-hidden
      className={cn("hook-rail pointer-events-none absolute inset-0 transition-opacity duration-200", className)}
      style={{ opacity: y === null ? 0 : 1 }}
    >
      <span
        className="absolute left-0.5 w-px bg-current"
        style={{ top: from, height: Math.max(0, end - CORNER - from), transition: move }}
      />
      <svg
        width="12"
        height="7"
        viewBox="0 0 12 7"
        fill="none"
        className="absolute left-0.5"
        style={{ top: end - CORNER, transition: `top 0.35s ${EASE}` }}
      >
        <path d="M0.5 0a6 6 0 0 0 6 6H12" stroke="currentColor" />
      </svg>
    </span>
  );
}

type SessionRowProps = {
  bee: Bee;
  active: boolean;
  rowRef: (el: HTMLElement | null) => void;
  onHover: () => void;
  onClick: () => void;
};

// One session: its title, then its age, or a status mark while it works or
// needs you. On hover the age makes way for a "..." menu with Export,
// Archive and Delete.
function SessionRow({ bee, active, rowRef, onHover, onClick }: SessionRowProps) {
  const [armed, setArmed] = useState(false); // Delete was clicked once
  const attention = bee.busy || bee.permissionRequests.length > 0;
  const where = bee.worktree ? `on branch ${bee.worktree.branch}` : "in the main folder";

  return (
    <div
      ref={rowRef}
      onMouseEnter={onHover}
      onFocus={onHover}
      className={cn(
        // ml-3.5 starts the row where the rail's hook ends, so the hook
        // runs into the row's edge instead of over its background.
        "group/row ml-3.5 flex h-7 items-center gap-2 rounded-md pr-1 pl-1.5 text-sm transition-colors",
        active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-foreground/55 hover:bg-sidebar-accent/50 hover:text-foreground/85",
        bee.archived && "opacity-60",
      )}
    >
      <button
        title={`${bee.title}, ${bee.startedBy === "queen" ? "started by Queen Bee" : "started by you"}, ${where}`}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className={cn("h-full min-w-0 flex-1 truncate rounded text-left focus-visible:outline-2 focus-visible:outline-ring", active && "font-medium")}
      >{bee.title}</button>
      <span className="shrink-0 group-hover/row:hidden group-focus-within/row:hidden group-has-[[data-state=open]]/row:hidden">
        {attention ? (
          <StatusDot bee={bee} />
        ) : (
          <span className="text-xs text-muted-foreground tabular-nums">{timeAgo(bee.updatedAt)}</span>
        )}
      </span>
      <span className="hidden group-hover/row:flex group-focus-within/row:flex has-[[data-state=open]]:flex">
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
const IconButton = forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(function IconButton(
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
