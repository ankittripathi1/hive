import { useRef, useState } from "react";
import { Archive, ArchiveRestore, Check, CheckCheck, CircleAlert, ChevronDown, Crown, FileText, FolderPlus, Gauge, Inbox, Layers, NotebookPen, Plus, Search, Settings, X } from "lucide-react";
import { Popover, Tooltip } from "radix-ui";
import { cn } from "@/shared/utils";
import type { Bee, PlanLimits, Project } from "@shared/bee";
import { newDraft, type Selection, type View } from "@/view";
import { matchesQuery, ProjectMenu, SessionList } from "@/features/projects/SessionList";
import { ProjectBadge } from "@/shared/ProjectBadge";
import { StatusDot } from "@/shared/StatusDot";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { useStoredState } from "@/shared/useStoredState";
import { SidebarTooltip } from "@/shared/ui/sidebar-tooltip";
import { Button } from "@/shared/ui/button";
import { usePanelTransition } from "@/shared/ui/usePanelTransition";
import { Input } from "@/shared/ui/input";
import type { ProjectError } from "@/features/projects/useProjects";
import { attentionItems, projectStatusBee, showTurn, type AttentionItem } from "@/features/attention/attention";
import { AttentionBadge, AttentionInbox } from "@/features/attention/AttentionInbox";
import { isSettledProject } from "@/features/projects/settledProject";

type Props = {
  collapsed: boolean;
  view: View;
  onView: (view: View) => void;
  queen?: Bee;
  queenOpen: boolean; // the Queen's tab is the one showing
  onOpenQueen: () => void;
  projects: Project[];
  bees: Bee[];
  onOpenProject: (path: string) => void;
  onOpenSession: (path: string, selection: Selection) => void;
  onRemoveProject: (path: string) => void;
  selected?: Selection;
  limits: PlanLimits[];
  onAddProject: () => void;
  projectsLoading: boolean; // the first project list hasn't arrived yet
  projectError: ProjectError | null; // the last load, add or remove that failed
  onDismissProjectError: () => void;
};

// Both rail sizes share the same action order and vertical positions.
export function NavRail({ collapsed, view, onView, queen, queenOpen, onOpenQueen, projects, bees, onOpenProject, onOpenSession, onRemoveProject, selected, limits, onAddProject, projectsLoading, projectError, onDismissProjectError }: Props) {
  const { sliding } = usePanelTransition(!collapsed);
  const activePath = view.kind === "project" ? view.path : null;
  const working = (path: string) => projectStatusBee(bees.filter((b) => b.role === "worker" && b.cwd === path));
  // Sessions of removed projects can't open, so they stay out of the inbox.
  const attention = attentionItems(bees).filter((item) => item.bee.role === "queen" || projects.some((p) => p.path === item.bee.cwd));
  const [inboxOpen, setInboxOpen] = useState(false);
  // The session search. null while the search field is closed.
  const [query, setQuery] = useState<string | null>(null);
  const searching = !collapsed && !!query?.trim();
  // The project the session list shows, or null for all of them. It is kept
  // across restarts. A removed project falls back to all.
  const [filterPath, setFilterPath] = useStoredState<string | null>("hive.sessionFilter", null);
  const filter = projects.find((p) => p.path === filterPath);
  const [archived, setArchived] = useState(false); // list only the archived sessions
  // Sessions of removed projects can't open, so they stay out of the list.
  const listBees = bees.filter((b) => b.role === "worker" && (filter ? b.cwd === filter.path : projects.some((p) => p.path === b.cwd)));
  const noMatches = searching && !listBees.some((b) => matchesQuery(b, query!));
  // The collapsed rail shows projects, not sessions. Settled ones sit in their own folded group.
  const [settledOpen, setSettledOpen] = useState(false);
  const settledProjects = collapsed ? projects.filter((p) => p.path !== activePath && isSettledProject(p.path, bees)) : [];
  const currentProjects = projects.filter((p) => !settledProjects.includes(p));
  const inboxAnchor = useRef<HTMLDivElement>(null);
  const newSession = (path: string) => onOpenSession(path, newDraft(path));
  function openAttention(item: AttentionItem) {
    setInboxOpen(false);
    if (item.bee.role === "queen") onOpenQueen();
    else onOpenSession(item.bee.cwd, { kind: "bee", beeId: item.bee.id });
    showTurn({ beeId: item.bee.id, to: item.kind === "needs-you" ? "latest" : "turn" });
  }
  function renderProject(project: Project) {
    const bee = working(project.path);
    return <NavItem key={project.path} label={project.name} tooltip={`${project.name} · ${project.path}`} collapsed active={activePath === project.path} onClick={() => onOpenProject(project.path)} status={bee && <StatusDot bee={bee} />}>
      <ProjectBadge name={project.name} path={project.path} className="size-5" />
    </NavItem>;
  }
  const highUsage = limits.some((limit) => limit.fiveHour >= 0.8 || limit.sevenDay >= 0.8);

  return (
    <Tooltip.Provider delayDuration={250}>
      <nav aria-label="Main navigation" data-collapsed={collapsed || undefined} className="hive-main-navigation flex h-full min-w-0 flex-col bg-sidebar text-sidebar-foreground">
        <div className="space-y-0.5 px-2 pt-2">
          <NavItem label="Queen Bee" collapsed={collapsed} active={queenOpen} onClick={onOpenQueen} status={queen && (!collapsed || queen.busy || queen.permissionRequests.length> 0) && <StatusDot bee={queen} />}>
            <Crown className="text-primary" />
          </NavItem>
          <Popover.Root open={inboxOpen} onOpenChange={setInboxOpen}>
            <Popover.Anchor asChild>
              <div ref={inboxAnchor}>
                <NavItem label="Inbox" collapsed={collapsed} active={inboxOpen} onClick={() => setInboxOpen((value) => !value)} status={attention.length > 0 && <AttentionBadge items={attention} />}>
                  <Inbox className="text-muted-foreground" />
                </NavItem>
              </div>
            </Popover.Anchor>
            <Popover.Portal>
              <Popover.Content
                side="right"
                align="start"
                sideOffset={8}
                collisionPadding={12}
                aria-label="Attention inbox"
                // The inbox button toggles the popover itself, so a click on it isn't "outside".
                onInteractOutside={(event) => { if (inboxAnchor.current?.contains(event.target as Node)) event.preventDefault(); }}
                className="z-40 flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl outline-none"
              >
                <AttentionInbox items={attention} projects={projects} onOpen={openAttention} />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <NavItem label="Notes" collapsed={collapsed} active={view.kind === "notes"} onClick={() => onView({ kind: "notes" })}>
            <NotebookPen className="text-violet-600 dark:text-violet-400" />
          </NavItem>
          <NavItem label="Docs" collapsed={collapsed} active={view.kind === "docs"} onClick={() => onView({ kind: "docs" })}>
            <FileText className="text-sky-600 dark:text-sky-400" />
          </NavItem>
        </div>

        {collapsed ? (
          <div className="my-3 h-px shrink-0" />
        ) : (
          <div className="mx-2 mt-2 mb-1 flex h-7 shrink-0 items-center gap-0.5">
            <ProjectFilter
              projects={projects}
              filter={filter}
              onFilter={(path) => { setFilterPath(path); setArchived(false); }}
              status={(path) => working(path)}
              archived={archived}
              archivedCount={listBees.filter((b) => b.archived).length}
              onToggleArchived={() => setArchived(!archived)}
              onAddProject={onAddProject}
            />
            {filter && <ProjectMenu project={filter} onOpen={(session) => onOpenSession(filter.path, session)} onRemove={() => onRemoveProject(filter.path)} />}
            <Button variant="quiet" size="icon-sm" aria-label="Search sessions" title="Search sessions" aria-pressed={query !== null} onClick={() => setQuery(query === null ? "" : null)}>
              <Search className="size-3.5" />
            </Button>
            <NewSessionButton projects={projects} filter={filter} onNew={newSession} onAddProject={onAddProject} />
          </div>
        )}
        {!collapsed && query !== null && (
          <div className="relative mx-2 mb-1 shrink-0">
            <Input
              autoFocus
              value={query}
              placeholder="Search session titles"
              aria-label="Search session titles"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Escape") setQuery(null); }}
              className="h-8 pr-8 text-[0.8125rem]"
            />
            <Button variant="quiet" size="icon-sm" aria-label="Close search" title="Close search" onClick={() => setQuery(null)} className="absolute top-1/2 right-1 -translate-y-1/2">
              <X className="size-3.5" />
            </Button>
          </div>
        )}
        <div className={cn("min-h-0 flex-1 overflow-y-auto px-2 pb-2", sliding && "hive-nav-project-transition")} aria-label={collapsed ? "Projects" : "Sessions"}>
          {projectError && (collapsed ? (
            <NavItem label={`${projectError.message}. Click to retry.`} collapsed active={false} onClick={projectError.retry}>
              <CircleAlert className="text-destructive" />
            </NavItem>
          ) : (
            <div role="alert" className="mb-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs">
              <p className="break-words text-destructive">{projectError.message}</p>
              <div className="mt-1.5 flex gap-1">
                <Button variant="quiet" size="xs" onClick={projectError.retry}>Retry</Button>
                <Button variant="quiet" size="xs" onClick={onDismissProjectError}>Dismiss</Button>
              </div>
            </div>
          ))}
          {!collapsed && !projectsLoading && projects.length === 0 && (
            <button className="w-full rounded-md px-2.5 py-2 text-left text-xs text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={onAddProject}>Add your first project</button>
          )}
          {noMatches && (
            <p className="px-2.5 py-2 text-xs text-muted-foreground">No session titles match "{query!.trim()}".</p>
          )}
          {collapsed ? <>
            <div className="space-y-0.5">{currentProjects.map(renderProject)}</div>
            <SidebarTooltip label="Add project">
              <Button variant="quiet" size="icon-sm" aria-label="Add project" onClick={onAddProject} className="mx-auto mt-1 flex size-8">
                <Plus className="size-4" />
              </Button>
            </SidebarTooltip>
          </> : projects.length > 0 && !noMatches && (
            <SessionList
              bees={listBees}
              projects={projects}
              showProject={!filter}
              archived={archived}
              onShowActive={() => setArchived(false)}
              query={searching ? query! : ""}
              activePath={activePath && (!filter || filter.path === activePath) ? activePath : null}
              selected={selected ?? null}
              onOpen={onOpenSession}
            />
          )}
        </div>

        {settledProjects.length > 0 && <section aria-label="Settled projects" className="mx-2 flex max-h-[45%] min-h-0 shrink-0 flex-col">
          {settledOpen && <div id="settled-project-list" className="min-h-0 space-y-0.5 overflow-y-auto overscroll-contain pb-1">
            {settledProjects.map(renderProject)}
          </div>}
          <SidebarTooltip label={`Settled projects (${settledProjects.length})`}>
            <button type="button" aria-label={`Settled projects (${settledProjects.length})`} aria-expanded={settledOpen} aria-controls={settledOpen ? "settled-project-list" : undefined} onClick={() => setSettledOpen(!settledOpen)} className="mx-auto flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring">
              <CheckCheck className="size-4" />
            </button>
          </SidebarTooltip>
        </section>}
        <div role="group" aria-label="Usage and settings" className={cn("flex shrink-0 gap-1 p-2", collapsed ? "flex-col items-center" : "items-center")}>
          {[
            { kind: "usage" as const, label: highUsage ? "Plan usage · Near limit" : "Plan usage", icon: Gauge },
            { kind: "settings" as const, label: "Settings", icon: Settings },
          ].map(({ kind, label, icon: Icon }) => <SidebarTooltip key={kind} label={label}>
            <button type="button" aria-label={label} aria-current={view.kind === kind ? "page" : undefined} onClick={() => onView({ kind })} className={cn("grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring", view.kind === kind && "bg-sidebar-accent text-sidebar-foreground")}>
              <Icon aria-hidden="true" className={cn("size-4", kind === "usage" && highUsage && "text-destructive")} />
            </button>
          </SidebarTooltip>)}
        </div>
      </nav>
    </Tooltip.Provider>
  );
}

type NavItemProps = {
  active: boolean;
  collapsed: boolean;
  label: string;
  tooltip?: string;
  onClick: () => void;
  children: React.ReactNode;
  status?: React.ReactNode;
};

function NavItem({ active, collapsed, label, tooltip = label, onClick, children, status }: NavItemProps) {
  return (
    <SidebarTooltip label={tooltip} enabled={collapsed}>
      <button
        type="button"
        aria-label={label}
        title={collapsed ? undefined : tooltip}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className={cn(
          "hive-nav-item relative flex shrink-0 items-center rounded-md text-left text-[0.8125rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&>svg]:shrink-0",
          collapsed ? "mx-auto size-9 justify-center [&>svg]:size-4" : "h-9 w-full gap-2 px-2 [&>svg]:size-4",
          active ? "bg-sidebar-accent text-sidebar-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
     >
        {children}
        {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
        {status && <span className={collapsed ? "absolute top-0.5 right-0.5 rounded-full bg-sidebar p-0.5" : "ml-auto flex shrink-0"}>{status}</span>}
      </button>
    </SidebarTooltip>
  );
}

type ProjectFilterProps = {
  projects: Project[];
  filter: Project | undefined; // the project the list shows; unset shows all
  onFilter: (path: string | null) => void;
  status: (path: string) => Bee | undefined; // a project's busiest session, for its dot
  archived: boolean;
  archivedCount: number; // archived sessions in the list's projects
  onToggleArchived: () => void;
  onAddProject: () => void;
};

// The session list's header button. It picks one project or all of them,
// switches to the archived sessions, and adds projects.
function ProjectFilter({ projects, filter, onFilter, status, archived, archivedCount, onToggleArchived, onAddProject }: ProjectFilterProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Show sessions from: ${filter?.name ?? "All projects"}`} className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-sidebar-accent">
          {filter && <ProjectBadge name={filter.name} path={filter.path} className="size-4 text-[0.5625rem]" />}
          <span className="truncate">{filter?.name ?? "All projects"}{archived && " · Archived"}</span>
          <ChevronDown aria-hidden="true" className="size-3 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onSelect={() => onFilter(null)}>
          <Layers />
          <span className="flex-1">All projects</span>
          {!filter && <Check aria-label="Showing" />}
        </DropdownMenuItem>
        {projects.map((project) => {
          const bee = status(project.path);
          return (
            <DropdownMenuItem key={project.path} title={project.path} onSelect={() => onFilter(project.path)}>
              <ProjectBadge name={project.name} path={project.path} className="size-4 text-[0.5625rem]" />
              <span className="min-w-0 flex-1 truncate">{project.name}</span>
              {bee && <StatusDot bee={bee} />}
              {filter?.path === project.path && <Check aria-label="Showing" />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        {(archivedCount > 0 || archived) && (
          <DropdownMenuItem onSelect={onToggleArchived}>
            {archived ? <ArchiveRestore /> : <Archive />}
            {archived ? "Show active sessions" : `Show archived (${archivedCount})`}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onAddProject}>
          <FolderPlus />
          Add project
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Starts a new session. With one project in view it starts there right away;
// with all projects in view it asks which one first.
function NewSessionButton({ projects, filter, onNew, onAddProject }: {
  projects: Project[]; filter: Project | undefined; onNew: (path: string) => void; onAddProject: () => void;
}) {
  const only = filter ?? (projects.length === 1 ? projects[0] : undefined);
  if (only || projects.length === 0) {
    const label = only ? `New session in ${only.name}` : "Add project";
    return (
      <Button variant="quiet" size="icon-sm" aria-label={label} title={label} onClick={() => (only ? onNew(only.path) : onAddProject())}>
        <Plus className="size-4" />
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="quiet" size="icon-sm" aria-label="New session" title="New session">
          <Plus className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {projects.map((project) => (
          <DropdownMenuItem key={project.path} title={project.path} onSelect={() => onNew(project.path)}>
            <ProjectBadge name={project.name} path={project.path} className="size-4 text-[0.5625rem]" />
            <span className="min-w-0 flex-1 truncate">{project.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
