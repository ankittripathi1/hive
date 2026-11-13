import { forwardRef, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  CheckCheck,
  ChevronRight,
  Code,
  Crown,
  Download,
  LoaderCircle,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Terminal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, dropdownMenuParts, type MenuParts } from "@/shared/ui/dropdown-menu";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger, contextMenuParts } from "@/shared/ui/context-menu";
import { Collapsible } from "radix-ui";
import { useTerminalSessions } from "./useTerminalSessions";
import { cn } from "@/shared/utils";
import type { Bee, Project } from "@shared/bee";
import { timeAgo } from "@/shared/format";
import { rpc } from "@/rpc";
import type { Selection } from "@/view";
import { ProjectBadge } from "@/shared/ProjectBadge";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { StatusDot } from "@/shared/StatusDot";
import { Button } from "@/shared/ui/button";
import { useStoredState } from "@/shared/useStoredState";

type Props = {
  bees: Bee[]; // the worker bees of the projects in the list
  projects: Project[]; // every project, to name each card's project
  showProject: boolean; // name the project on each card; off when the list shows one project
  archived: boolean; // list only the archived sessions
  onShowActive: () => void; // go back from the archived list
  query: string; // the sidebar search; when set, it lists matches from both lists
  activePath: string | null; // the open project, when it is in the list
  selected: Selection | null; // the open project's session, highlighted in the list
  onOpen: (path: string, selection: Selection) => void;
};

// True when a session's title has the search text in it, ignoring case.
export function matchesQuery(bee: Bee, query: string) {
  return bee.title.toLowerCase().includes(query.trim().toLowerCase());
}

// Every session as one card, pinned first, then newest first. The order
// follows when a session started, so cards don't jump while they work. Each
// card can name its project, and a crown marks the ones the Queen started.
// Settled sessions fold under a "Settled" row at the bottom. The list shows
// either the active or the archived sessions; the open one always stays.
// A search shows matches from all of them.
export function SessionList({ bees, projects, showProject, archived, onShowActive, query, activePath, selected, onOpen }: Props) {
  useNow(30_000); // keeps the "5m" labels fresh
  const [settledExpanded, setSettledExpanded] = useStoredState("hive.settledSessionsOpen", false);
  const searching = query.trim() !== "";
  const settledOpen = settledExpanded || searching;
  const activeId = selected?.kind === "bee" ? selected.beeId : null;
  const draftProject = selected?.kind === "new" ? projects.find((p) => p.path === activePath) : undefined;
  const projectOf = (bee: Bee) => (showProject ? projects.find((p) => p.path === bee.cwd) : undefined);
  const open = (bee: Bee) => onOpen(bee.cwd, { kind: "bee", beeId: bee.id });

  const sorted = [...bees].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt - a.createdAt);
  const visible = sorted.filter((b) => (searching ? matchesQuery(b, query) : b.archived === archived || b.id === activeId));
  // The archived list has no Settled group: everything there is put away already.
  const settled = archived && !searching ? [] : visible.filter((b) => b.settledAt !== undefined);
  const current = visible.filter((b) => !settled.includes(b));

  return (
    <div>
      {archived && !searching && (
        <div className="flex h-7 items-center justify-between pl-2 text-xs text-muted-foreground">
          <span>Archived sessions</span>
          <Button variant="quiet" size="xs" onClick={onShowActive}>Show active</Button>
        </div>
      )}
      {visible.length === 0 && !searching && !draftProject && (
        <p className="flex h-8 items-center px-2 text-[0.8125rem] text-muted-foreground">{archived ? "No archived sessions" : "No sessions yet"}</p>
      )}
      {draftProject && selected && (
        <div className="hive-session-hook relative mb-1 rounded-md px-2 py-1.5">
          <button type="button" aria-current="page" aria-label={`New session in ${draftProject.name}`} onClick={() => onOpen(draftProject.path, selected)} className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <div className="pointer-events-none relative flex h-5 items-center gap-2 text-[0.8125rem]">
            <Plus aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            New session
          </div>
          {showProject && <ProjectLine project={draftProject} />}
        </div>
      )}
      <Cards bees={current} activeId={activeId} projectOf={projectOf} onOpen={open} />
      {settled.length > 0 && (
        <div className="mt-2">
          <button type="button" aria-expanded={settledOpen} disabled={searching} onClick={() => setSettledExpanded(!settledOpen)} className="relative mb-1 flex h-8 w-full items-center gap-1.5 rounded-md pr-2 pl-2 text-left text-[0.8125rem] text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:hover:bg-transparent">
            <ChevronRight className={cn("hive-disclosure-icon size-3 shrink-0", settledOpen && "rotate-90")} />
            <span className="flex-1">Settled</span>
            <span className="tabular-nums">{settled.length}</span>
          </button>
          <Cards bees={settled} activeId={activeId} folded={!settledOpen} limit={SHOWN} projectOf={projectOf} onOpen={open} />
        </div>
      )}
    </div>
  );
}

// How many settled sessions show before "Show more".
const SHOWN = 8;

type CardsProps = {
  bees: Bee[];
  activeId: string | null;
  folded?: boolean; // show only the open session, for a folded group
  limit?: number; // rows shown before "Show more"; unset shows all
  projectOf: (bee: Bee) => Project | undefined; // the project to name on the card, if any
  onOpen: (bee: Bee) => void;
};

// Every row folds on its own. The open session never folds, so it stays in
// place while the rows around it grow in or shrink away.
function Cards({ bees, activeId, folded = false, limit = Infinity, projectOf, onOpen }: CardsProps) {
  const [showAll, setShowAll] = useState(false);
  const shown = (bee: Bee, i: number) => bee.id === activeId || (!folded && (i < limit || showAll));
  const hiddenCount = bees.slice(limit).filter((b) => b.id !== activeId).length;
  return (
    <div>
      {/* Each row has 4px on top, and -mt-1 cancels it for the first one. */}
      <div className={cn("flex flex-col", bees.some(shown) && "-mt-1")}>
        {bees.map((bee, i) => (
          <Collapsible.Root key={bee.id} open={shown(bee, i)}>
            <Collapsible.Content className="hive-collapse">
              <div className="pt-1">
                <SessionCard bee={bee} project={projectOf(bee)} active={bee.id === activeId} onClick={() => onOpen(bee)} />
              </div>
            </Collapsible.Content>
          </Collapsible.Root>
        ))}
      </div>
      {!folded && (showAll || hiddenCount > 0) && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className="flex h-8 items-center gap-1 rounded px-3 text-[0.8125rem] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          {showAll ? "Show less" : `Show ${hiddenCount} more`}
        </button>
      )}
    </div>
  );
}

// The small second line of a card: the project's badge and name.
function ProjectLine({ project, branch }: { project: Project; branch?: string }) {
  return (
    <div className="pointer-events-none relative mt-0.5 flex min-w-0 items-center gap-1.5 pl-[1.375rem] text-[0.6875rem] text-muted-foreground">
      <ProjectBadge name={project.name} path={project.path} className="size-3.5 rounded-[3px] text-[0.5rem]" />
      <span className="truncate">{project.name}{branch && ` · ${branch}`}</span>
    </div>
  );
}

export type ProjectMenuProps = {
  project: Project;
  onOpen: (selection: Selection) => void;
  onRemove: () => void;
};

// The project's "..." menu.
export function ProjectMenu(props: ProjectMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <IconButton title={`${props.project.name} actions`}>
          <MoreHorizontal />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onClick={stop}>
        <ProjectMenuItems {...props} parts={dropdownMenuParts} close={() => setOpen(false)} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The project menu's items. They mount only while the menu is open,
// so terminal sessions load only then.
function ProjectMenuItems({ parts: M, project, onOpen, onRemove, close }: ProjectMenuProps & { parts: MenuParts; close: () => void }) {
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const terminal = useTerminalSessions(project.path);

  return (
    <>
      <M.Item onSelect={() => rpc.request.openInEditor({ path: project.path })}>
        <Code />
        Open in editor
      </M.Item>
      {terminal.length > 0 && (
        <M.Sub>
          <M.SubTrigger>
            <Terminal />
            Continue from the terminal
          </M.SubTrigger>
          <M.SubContent className="max-h-80 w-72 overflow-y-auto" onClick={stop}>
            {terminal.map((s) => (
              <M.Item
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
                    close();
                  } catch {
                    setError("Couldn't open this session. Try again.");
                  } finally {
                    setOpening(null);
                  }
                }}
              >
                <span className="min-w-0 flex-1 truncate">{opening === s.sessionId ? "Opening…" : s.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeAgo(s.updatedAt)}</span>
              </M.Item>
            ))}
            {error && <p role="alert" className="px-2 py-1.5 text-xs text-destructive">{error}</p>}
          </M.SubContent>
        </M.Sub>
      )}
      <M.Separator />
      <M.Item destructive onSelect={onRemove}>
        <X />
        Remove from Hive
      </M.Item>
    </>
  );
}

type CardProps = {
  bee: Bee;
  project?: Project; // named on a second line when set
  active: boolean;
  onClick: () => void;
};

// A menu action that runs on the row: the words shown while it runs and
// after it fails, and the call itself, kept so Retry can run it again.
type Action = { pending: string; failed: string; run: () => Promise<unknown> };

// One card: provider icon, title, then age or live status. A crown marks a
// session the Queen started. With a project, a second line names it and the
// session's branch. Its menu opens from the "..." button or by right-clicking.
// Archive, delete and the rest show a spinner while they run. If one fails,
// the card stays and says so, with Retry and Dismiss.
function SessionCard({ bee, project, active, onClick }: CardProps) {
  const [armed, setArmed] = useState(false); // Delete was clicked once
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = action !== null && error === null;
  const attention = bee.busy || bee.permissionRequests.length > 0;
  const disarm = (open: boolean) => !open && setArmed(false);

  async function perform(next: Action) {
    setAction(next);
    setError(null);
    try {
      await next.run();
      setAction(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const menu = { bee, armed, running, onArm: () => setArmed(true), perform };

  return (
    <ContextMenu onOpenChange={disarm}>
      <ContextMenuTrigger asChild>
        <div
          aria-busy={running || undefined}
          className={cn(
            "hive-session-hook group/row relative rounded-md px-2 py-1.5",
            active ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/50 data-[state=open]:bg-sidebar-accent/50",
            bee.archived && "opacity-60",
          )}
        >
          {/* The whole card is one button; the text on top lets clicks through. */}
          <button
            title={`${bee.title} (${bee.provider}), ${bee.startedBy === "queen" ? "started by Queen Bee" : "started by you"}, ${bee.worktree ? `on branch ${bee.worktree.branch}` : "in the main folder"}`}
            aria-label={bee.title}
            aria-current={active ? "page" : undefined}
            onClick={onClick}
            className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="pointer-events-none relative flex h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <ProviderIcon provider={bee.provider} className="size-3.5 shrink-0" />
            <span className={cn("min-w-0 flex-1 truncate text-[0.8125rem]", active ? "text-foreground" : "text-foreground/85")}>{bee.title}</span>
            {bee.startedBy === "queen" && <Crown aria-label="Started by Queen Bee" className="size-3 shrink-0 text-primary" />}
            {bee.pinned && <Pin aria-label="Pinned" className="size-3 shrink-0" />}
            <span className="w-6 shrink-0 text-right text-[0.625rem] tabular-nums transition-opacity duration-100 group-hover/row:opacity-0 group-focus-within/row:opacity-0 group-has-[[data-state=open]]/row:opacity-0">
              {running ? <LoaderCircle aria-label={action?.pending} className="ml-auto size-3 motion-safe:animate-spin" /> : attention ? <StatusDot bee={bee} /> : timeAgo(bee.updatedAt)}
            </span>
          </div>
          {project && <ProjectLine project={project} branch={bee.worktree?.branch} />}
          {action && error !== null && (
            <div role="alert" className="relative mt-1 text-xs">
              <p className="text-destructive">{action.failed}</p>
              <p className="line-clamp-2 break-words text-muted-foreground" title={error}>{error}</p>
              <div className="mt-1 flex gap-1">
                <Button variant="quiet" size="xs" onClick={() => perform(action)}>Retry</Button>
                <Button variant="quiet" size="xs" onClick={() => { setAction(null); setError(null); }}>Dismiss</Button>
              </div>
            </div>
          )}
          <span className="pointer-events-none absolute top-0.5 right-1 flex opacity-0 transition-opacity duration-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100">
            <DropdownMenu onOpenChange={disarm}>
              <DropdownMenuTrigger asChild>
                <IconButton title="More">
                  <MoreHorizontal />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" onClick={stop}>
                <SessionMenuItems parts={dropdownMenuParts} {...menu} />
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent onClick={stop}>
        <SessionMenuItems parts={contextMenuParts} {...menu} />
      </ContextMenuContent>
    </ContextMenu>
  );
}

type SessionMenuProps = {
  parts: MenuParts;
  bee: Bee;
  armed: boolean;
  running: boolean; // an action is still running, so the others wait
  onArm: () => void;
  perform: (action: Action) => void;
};

// A session's menu items, shared by its "..." menu and its right-click menu.
// Settle and pin undo each other, like in t3code: settling drops the pin,
// and pinning a settled session brings it back.
function SessionMenuItems({ parts: M, bee, armed, running, onArm, perform }: SessionMenuProps) {
  const id = { beeId: bee.id };
  return (
    <>
      {bee.pinned ? (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Unpinning", failed: "Couldn't unpin this session.", run: () => rpc.request.pinBee({ ...id, pinned: false }) })}>
          <PinOff />
          Unpin
        </M.Item>
      ) : (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Pinning", failed: "Couldn't pin this session.", run: () => rpc.request.pinBee({ ...id, pinned: true }) })}>
          <Pin />
          Pin to top
        </M.Item>
      )}
      {!bee.archived && (bee.settledAt !== undefined ? (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Unsettling", failed: "Couldn't unsettle this session.", run: () => rpc.request.unsettleBee(id) })}>
          <Undo2 />
          Unsettle
        </M.Item>
      ) : (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Settling", failed: "Couldn't settle this session.", run: () => rpc.request.settleBee(id) })}>
          <CheckCheck />
          Settle
        </M.Item>
      ))}
      <M.Item disabled={running} onSelect={() => perform({ pending: "Exporting", failed: "Couldn't export the transcript.", run: () => rpc.request.exportBee(id) })}>
        <Download />
        Export transcript
      </M.Item>
      {bee.archived ? (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Unarchiving", failed: "Couldn't unarchive this session.", run: () => rpc.request.unarchiveBee(id) })}>
          <ArchiveRestore />
          Unarchive
        </M.Item>
      ) : (
        <M.Item disabled={running} onSelect={() => perform({ pending: "Archiving", failed: "Couldn't archive this session.", run: () => rpc.request.archiveBee(id) })}>
          <Archive />
          Archive
        </M.Item>
      )}
      <M.Separator />
      {/* Deleting can't be undone, so the first click only asks again. */}
      <M.Item
        destructive
        disabled={running}
        onSelect={(e) => {
          if (armed) return void perform({ pending: "Deleting", failed: "Couldn't delete this session.", run: () => rpc.request.deleteBee(id) });
          e.preventDefault();
          onArm();
        }}
      >
        <Trash2 />
        {armed ? (bee.worktree ? "Delete with its branch?" : "Delete for good?") : "Delete"}
      </M.Item>
    </>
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
    <Button
      ref={ref}
      variant="quiet"
      size="icon-sm"
      title={title}
      aria-label={title}
      className="hover:bg-background/70 data-[state=open]:bg-background/70 [&_svg]:size-3.5"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </Button>
  );
});

// Re-renders the component every `ms`, for labels that depend on the time.
function useNow(ms: number) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
