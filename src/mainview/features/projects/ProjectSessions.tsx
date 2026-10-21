import { forwardRef, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Code,
  Crown,
  Download,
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
} from "@/shared/ui/dropdown-menu";
import { Collapsible } from "radix-ui";
import { useTerminalSessions } from "./useTerminalSessions";
import { cn } from "@/shared/utils";
import type { Bee, Project } from "../../../shared/bee";
import { timeAgo } from "@/shared/format";
import { rpc } from "@/rpc";
import { newDraft, type Selection } from "@/view";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { StatusDot } from "@/shared/StatusDot";
import { Button } from "@/shared/ui/button";

type Props = {
  path: string; // the project folder
  bees: Bee[]; // the project's worker bees
  selected: Selection | null; // the open session, highlighted in the list
  showArchived: boolean;
  onOpen: (selection: Selection) => void;
};

// A project's sessions as cards, newest first. The ones the Queen started
// fold under one "Queen workers" row. Archived sessions show only when asked
// for, or while one is open. Hovering a card shows its "..." menu.
export function ProjectSessions({ path, bees, selected, showArchived, onOpen }: Props) {
  useNow(30_000); // keeps the "5m" labels fresh
  const [queenExpanded, setQueenExpanded] = useStoredSet("hive.expandedQueenWorkers");
  const queenOpen = queenExpanded.has(path);

  const sorted = [...bees].sort((a, b) => b.updatedAt - a.updatedAt);
  const visible = sorted.filter((b) => !b.archived || showArchived || (selected?.kind === "bee" && selected.beeId === b.id));
  const userBees = visible.filter((b) => b.startedBy !== "queen");
  const queenBees = visible.filter((b) => b.startedBy === "queen");
  const activeId = selected?.kind === "bee" ? selected.beeId : null;
  // While folded, the open Queen session stays visible under the header.
  const pinnedQueenBee = queenOpen ? undefined : queenBees.find((b) => b.id === activeId);
  const queenWorking = queenBees.find((b) => b.busy || b.permissionRequests.length > 0);

  return (
    <div>
      {visible.length === 0 && (
        <button
          className="flex h-8 w-full items-center px-2 text-left text-[0.8125rem] text-muted-foreground hover:text-foreground"
          onClick={() => onOpen(newDraft(path))}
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
        <Collapsible.Root className="mt-2" open={queenOpen} onOpenChange={(open) => setQueenExpanded(path, open)}>
          <Collapsible.Trigger className="hive-session-hook relative mb-1 flex h-8 w-full items-center gap-1.5 rounded-md pr-2 pl-3 text-left text-[0.8125rem] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <ChevronRight className={cn("hive-disclosure-icon size-3 shrink-0", queenOpen && "rotate-90")} />
            <Crown className="size-3 shrink-0 text-primary" />
            <span className="flex-1">Queen workers</span>
            <span className="tabular-nums">{queenBees.length}</span>
            {!queenOpen && queenWorking && <StatusDot bee={queenWorking} />}
          </Collapsible.Trigger>
          <Collapsible.Content className="hive-collapse">
            <SessionList
              bees={queenBees}
              activeId={activeId}
              onOpen={(beeId) => onOpen({ kind: "bee", beeId })}
            />
          </Collapsible.Content>
          {pinnedQueenBee && (
            <SessionCard bee={pinnedQueenBee} active onClick={() => onOpen({ kind: "bee", beeId: pinnedQueenBee.id })} />
          )}
        </Collapsible.Root>
      )}
    </div>
  );
}

// How many sessions a list shows before "Show more".
const SHOWN = 6;

type ListProps = {
  bees: Bee[];
  activeId: string | null;
  onOpen: (beeId: string) => void;
};

// Each origin gets its own limit, so Queen activity can't crowd out user sessions.
function SessionList({ bees, activeId, onOpen }: ListProps) {
  const [showAll, setShowAll] = useState(false);
  const first = bees.slice(0, SHOWN);
  const rest = bees.slice(SHOWN);
  // While folded, an open session from the hidden part stays visible.
  const pinned = showAll ? undefined : rest.find((b) => b.id === activeId);
  const hiddenCount = rest.length - (pinned ? 1 : 0);
  const card = (bee: Bee) => (
    <SessionCard key={bee.id} bee={bee} active={bee.id === activeId} onClick={() => onOpen(bee.id)} />
  );
  return (
    <Collapsible.Root open={showAll} onOpenChange={setShowAll}>
      <div className="flex flex-col gap-1">{first.map(card)}</div>
      <Collapsible.Content className="hive-collapse">
        <div className="flex flex-col gap-1 pt-1">{rest.map(card)}</div>
      </Collapsible.Content>
      {pinned && <div className="flex flex-col gap-1 pt-1">{card(pinned)}</div>}
      {rest.length > 0 && (
        <Collapsible.Trigger className="flex h-8 items-center gap-1 rounded px-3 text-[0.8125rem] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          {showAll ? "Show less" : `Show ${hiddenCount} more`}
        </Collapsible.Trigger>
      )}
    </Collapsible.Root>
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
  onClick: () => void;
};

// One compact row: provider icon, title, then age or live status.
// Model and branch details remain available in the session itself.
function SessionCard({ bee, active, onClick }: CardProps) {
  const [armed, setArmed] = useState(false); // Delete was clicked once
  const attention = bee.busy || bee.permissionRequests.length > 0;

  return (
    <div
      className={cn(
        "hive-session-hook group/row relative rounded-md px-2 py-1.5",
        active ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/50",
        bee.archived && "opacity-60",
      )}
    >
      {/* The whole card is one button; the text on top lets clicks through. */}
      <button
        title={`${bee.title} (${bee.provider}), ${bee.startedBy === "queen" ? "started by Queen Bee" : "started by you"}, ${bee.worktree ? `on branch ${bee.worktree.branch}` : "in the main folder"}`}
        aria-label={bee.title}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
      />
      <div className="pointer-events-none relative flex h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <ProviderIcon provider={bee.provider} className="size-3.5 shrink-0" />
        <span className={cn("min-w-0 flex-1 truncate text-[0.8125rem]", active ? "text-foreground" : "text-foreground/85")}>{bee.title}</span>
        <span className="w-6 shrink-0 text-right text-[0.625rem] tabular-nums transition-opacity duration-100 group-hover/row:opacity-0 group-focus-within/row:opacity-0 group-has-[[data-state=open]]/row:opacity-0">
          {attention ? <StatusDot bee={bee} /> : timeAgo(bee.updatedAt)}
        </span>
      </div>
      <span className="pointer-events-none absolute top-0.5 right-1 flex opacity-0 transition-opacity duration-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100">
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
