import { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Code,
  Crown,
  Download,
  Folder,
  FolderOpen,
  GitBranch,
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Bee, Project, TerminalSession } from "../../shared/bee";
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

  return (
    <div className="space-y-0.5">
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
};

// One project row and, when open, its sessions under it. Archived sessions
// and sessions from the terminal show on request.
function ProjectGroup({ project, bees, open, onToggle, selected, onOpen, onRemove }: GroupProps) {
  const [showAll, setShowAll] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const terminal = useTerminalSessions(open ? project.path : null, bees.length);

  const sorted = [...bees].sort((a, b) => b.updatedAt - a.updatedAt);
  const active = sorted.filter((b) => !b.archived);
  const archived = sorted.filter((b) => b.archived);
  const shown = showAll ? active : active.slice(0, SHOWN);
  const working = active.find((b) => b.busy || b.permissionRequests.length > 0);
  const FolderIcon = open ? FolderOpen : Folder;

  return (
    <div>
      <Row active={selected?.kind === "new"} onClick={onToggle} title={project.path}>
        <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{project.name}</span>
        {!open && working && <StatusDot bee={working} />}
        <span className="hidden items-center gap-0.5 group-hover/row:flex has-[[data-state=open]]:flex">
          <IconButton title="New session" onClick={() => onOpen({ kind: "new", cwd: project.path })}>
            <Plus />
          </IconButton>
          <DropdownMenu>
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
              {archived.length > 0 && (
                <DropdownMenuItem onSelect={() => setShowArchived((s) => !s)}>
                  <Archive />
                  {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={onRemove}>
                <X />
                Remove from Hive
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </Row>

      {open && (
        <div className="ml-[15px] space-y-0.5 border-l border-border/70 pl-1.5">
          {active.length === 0 && (
            <button
              className="w-full px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onOpen({ kind: "new", cwd: project.path })}
            >
              No sessions yet. Start one
            </button>
          )}
          {[...shown, ...(showArchived ? archived : [])].map((bee) => (
            <SessionRow
              key={bee.id}
              bee={bee}
              active={selected?.kind === "bee" && selected.beeId === bee.id}
              onClick={() => onOpen({ kind: "bee", beeId: bee.id })}
            />
          ))}
          {active.length > SHOWN && (
            <SmallToggle onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Show less" : `Show ${active.length - SHOWN} more`}
            </SmallToggle>
          )}
          {terminal.length > 0 && (
            <SmallToggle onClick={() => setShowTerminal((s) => !s)}>
              <Terminal className="size-3" />
              {showTerminal ? "Hide terminal sessions" : `From the terminal (${terminal.length})`}
            </SmallToggle>
          )}
          {showTerminal &&
            terminal.map((s) => (
              <Row
                key={s.sessionId}
                title="Open in Hive. Your next message continues this session."
                onClick={async () => {
                  const bee = await rpc.request.openTerminalSession({ cwd: project.path, ...s });
                  onOpen({ kind: "bee", beeId: bee.id });
                }}
              >
                <Terminal className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeAgo(s.updatedAt)}</span>
              </Row>
            ))}
        </div>
      )}
    </div>
  );
}

// One session: status, title, and its age. On hover the age makes way for
// a "..." menu with Export, Archive and Delete. A crown marks bees the Queen
// started, and a branch icon marks bees on their own worktree.
function SessionRow({ bee, active, onClick }: { bee: Bee; active: boolean; onClick: () => void }) {
  const [armed, setArmed] = useState(false); // Delete was clicked once

  return (
    <Row active={active} onClick={onClick} className={cn(bee.archived && "opacity-60")}>
      <StatusDot bee={bee} />
      <span className="min-w-0 flex-1 truncate">{bee.title}</span>
      {bee.startedBy === "queen" && <Crown className="size-3 shrink-0 text-primary/70" aria-label="Started by the Queen" />}
      {bee.worktree && <GitBranch className="size-3 shrink-0 text-muted-foreground" aria-label={bee.worktree.branch} />}
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums group-hover/row:hidden group-has-[[data-state=open]]/row:hidden">
        {timeAgo(bee.updatedAt)}
      </span>
      <span className="hidden group-hover/row:flex has-[[data-state=open]]:flex">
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
    </Row>
  );
}

type RowProps = {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
};

// A clickable row in the tree. It's a div, not a button, because it holds
// buttons of its own (+ and the "..." menu).
function Row({ active, onClick, children, className, title }: RowProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      title={title}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      className={cn(
        "group/row flex h-8 w-full cursor-default items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-sidebar-accent",
        active && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[0_1px_0_var(--border)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

// React passes clicks from a menu (a portal) up to the row it sits in.
// The menus stop them, so picking an item doesn't also open the row.
const stop = (e: React.MouseEvent) => e.stopPropagation();

// A tiny icon button inside a row. It stops the click so the row doesn't open too.
function IconButton({ title, onClick, children, ...rest }: React.ComponentProps<"button">) {
  return (
    <button
      title={title}
      className="grid size-6 place-items-center rounded text-muted-foreground hover:bg-background/70 hover:text-foreground [&_svg]:size-3.5"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

// A quiet text button under a project's sessions, like "Show 3 more".
function SmallToggle({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
      onClick={onClick}
    >
      {children}
      <ChevronRight className="size-3" />
    </button>
  );
}

// Claude sessions run in a terminal in this project, not yet in Hive. Loads
// only for an open project (path not null), and again when its bee count
// changes, since opening one turns it into a bee.
function useTerminalSessions(path: string | null, beeCount: number): TerminalSession[] {
  const [sessions, setSessions] = useState<TerminalSession[]>([]);
  useEffect(() => {
    if (!path) return;
    rpc.request.listTerminalSessions({ cwd: path }).then(setSessions, () => setSessions([]));
  }, [path, beeCount]);
  return sessions;
}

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
