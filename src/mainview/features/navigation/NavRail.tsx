import { useRef, useState, type ReactNode } from "react";
import { CircleAlert, ChevronRight, Crown, FileText, Folder, FolderOpen, Inbox, NotebookPen, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, X } from "lucide-react";
import { Collapsible, Popover, Tooltip } from "radix-ui";
import { cn } from "@/shared/utils";
import type { Bee, PlanLimits, Project } from "@shared/bee";
import { newDraft, type Selection, type View } from "@/view";
import { IconButton, matchesQuery, ProjectContextMenu, ProjectMenu, ProjectSessions } from "@/features/projects/ProjectSessions";
import { PlanUsage } from "./PlanUsage";
import { ProjectBadge } from "@/shared/ProjectBadge";
import { SessionRail } from "@/features/projects/SessionRail";
import { StatusDot } from "@/shared/StatusDot";
import { SidebarTooltip } from "@/shared/ui/sidebar-tooltip";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { ProjectError } from "@/features/projects/useProjects";
import { attentionItems, projectStatusBee, showTurn, type AttentionItem } from "@/features/attention/attention";
import { AttentionBadge, AttentionInbox } from "@/features/attention/AttentionInbox";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  windowControls: ReactNode; // back and forward, shown next to the traffic lights when open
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

// Both rail sizes share the same actions and order. Only their labels change.
// Open, its top row holds the traffic lights, back/forward and the collapse
// button. Collapsed, the window bar takes that row and the expand button
// becomes the rail's first icon.
export function NavRail({ collapsed, onToggle, windowControls, view, onView, queen, queenOpen, onOpenQueen, projects, bees, onOpenProject, onOpenSession, onRemoveProject, selected, limits, onAddProject, projectsLoading, projectError, onDismissProjectError }: Props) {
  const activePath = view.kind === "project" ? view.path : null;
  const working = (path: string) => projectStatusBee(bees.filter((b) => b.role === "worker" && b.cwd === path));
  // Sessions of removed projects can't open, so they stay out of the inbox.
  const attention = attentionItems(bees).filter((item) => item.bee.role === "queen" || projects.some((p) => p.path === item.bee.cwd));
  const [inboxOpen, setInboxOpen] = useState(false);
  // The session search. null while the search field is closed.
  const [query, setQuery] = useState<string | null>(null);
  const searching = !collapsed && !!query?.trim();
  const projectBees = (path: string) => bees.filter((b) => b.role === "worker" && b.cwd === path);
  const shownProjects = searching ? projects.filter((p) => projectBees(p.path).some((b) => matchesQuery(b, query!))) : projects;
  const inboxAnchor = useRef<HTMLDivElement>(null);
  function openAttention(item: AttentionItem) {
    setInboxOpen(false);
    if (item.bee.role === "queen") onOpenQueen();
    else onOpenSession(item.bee.cwd, { kind: "bee", beeId: item.bee.id });
    showTurn({ beeId: item.bee.id, to: item.kind === "needs-you" ? "latest" : "turn" });
  }

  return (
    <Tooltip.Provider delayDuration={250}>
      <nav aria-label="Main navigation" data-collapsed={collapsed || undefined} className="hive-main-navigation flex h-full min-w-0 flex-col bg-sidebar text-sidebar-foreground">
        {!collapsed && (
          <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center pr-2 pl-20 hive-section-header">
            <div className="electrobun-webkit-app-region-no-drag flex items-center gap-0.5">{windowControls}</div>
            <Button variant="quiet" size="icon-sm" aria-label="Collapse sidebar" title="Collapse sidebar (⌘B)" aria-expanded onClick={onToggle} className="electrobun-webkit-app-region-no-drag ml-auto">
              <PanelLeftClose className="size-4" />
            </Button>
          </div>
        )}
        <div className={cn("space-y-0.5 px-2", collapsed ? "pt-3" : "pt-2")}>
          {collapsed && (
            <NavItem label="Expand sidebar (⌘B)" collapsed active={false} onClick={onToggle}>
              <PanelLeftOpen className="text-muted-foreground" />
            </NavItem>
          )}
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
          <div className="mx-2 mt-2 mb-0.5 flex h-6 shrink-0 items-center justify-between pl-2">
            <span className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground">Projects</span>
            <div className="flex items-center">
              <Button variant="quiet" size="icon-sm" aria-label="Search sessions" title="Search sessions" aria-pressed={query !== null} onClick={() => setQuery(query === null ? "" : null)}>
                <Search className="size-3.5" />
              </Button>
              <Button variant="quiet" size="icon-sm" aria-label="Add project" title="Add project" onClick={onAddProject}>
                <Plus className="size-4" />
              </Button>
            </div>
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
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Projects">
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
          {searching && shownProjects.length === 0 && (
            <p className="px-2.5 py-2 text-xs text-muted-foreground">No session titles match "{query!.trim()}".</p>
          )}
          <div className={cn(collapsed ? "space-y-0.5" : "space-y-2")}>
            {(collapsed ? projects : shownProjects).map((project) => {
              const bee = working(project.path);
              return (
                collapsed ? <NavItem key={project.path} label={project.name} tooltip={`${project.name} · ${project.path}`} collapsed active={activePath === project.path} onClick={() => onOpenProject(project.path)} status={bee && <StatusDot bee={bee} />}>
                  <ProjectBadge name={project.name} path={project.path} className="size-5" />
                </NavItem> : <ProjectTree
                  key={project.path}
                  project={project}
                  bees={projectBees(project.path)}
                  query={searching ? query! : ""}
                  selected={activePath === project.path ? selected ?? null : null}
                  onOpen={() => onOpenProject(project.path)}
                  onSession={(session) => onOpenSession(project.path, session)}
                  onRemove={() => onRemoveProject(project.path)}
                />
              );
            })}
          </div>
          {collapsed && (
            <SidebarTooltip label="Add project">
              <Button variant="quiet" size="icon-sm" aria-label="Add project" onClick={onAddProject} className="mx-auto mt-1 flex size-8">
                <Plus className="size-4" />
              </Button>
            </SidebarTooltip>
          )}
        </div>

        <div className="mx-2 shrink-0 space-y-0.5 mt-2 rounded-lg bg-sidebar-accent/40 pt-2 pb-2">
          <PlanUsage limits={limits} collapsed={collapsed} />
          <NavItem label="Settings" collapsed={collapsed} active={view.kind === "settings"} onClick={() => onView({ kind: "settings" })}>
            <Settings className="text-muted-foreground" />
          </NavItem>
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
          collapsed ? "mx-auto size-8 justify-center [&>svg]:size-4" : "h-8 w-full gap-2 px-2 [&>svg]:size-4",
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

// Sessions stay attached to their project, including when another project is open.
function ProjectTree({ project, bees, query, selected, onOpen, onSession, onRemove }: {
  project: Project; bees: Bee[]; query: string; selected: Selection | null;
  onOpen: () => void; onSession: (selection: Selection) => void; onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [showArchived, setShowArchived] = useState(false); // list only the archived sessions
  const attention = bees.find((bee) => !bee.archived && bee.permissionRequests.length> 0)
    ?? bees.find((bee) => !bee.archived && (bee.busy || bee.compacting));
  const open = expanded || query !== ""; // a search opens every project with matches
  const FolderIcon = open ? FolderOpen : Folder;
  // The "..." button and right-click open the same menu.
  const menu = { project, archivedCount: bees.filter((bee) => bee.archived).length, showArchived, onToggleArchived: () => { setShowArchived((value) => !value); setExpanded(true); }, onOpen: onSession, onRemove };
  return <Collapsible.Root asChild open={open} onOpenChange={setExpanded}><section aria-label={`${project.name} sessions`}>
    <ProjectContextMenu {...menu}><div className={cn("hive-project-heading group/project relative flex h-8 min-w-0 items-center gap-1 rounded-md", selected ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/50 data-[state=open]:bg-sidebar-accent/50")}>
      <SidebarTooltip label={project.path} delay={700}><button type="button" onClick={onOpen} aria-label={`Open ${project.name}`} className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring" /></SidebarTooltip>
      <Collapsible.Trigger aria-label={`${open ? "Collapse" : "Expand"} ${project.name}`} className="relative grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        {/* One icon: the folder, which turns into the chevron on hover or focus. */}
        <FolderIcon className="col-start-1 row-start-1 size-4 group-hover/project:invisible group-focus-within/project:invisible" />
        <ChevronRight className={cn("hive-disclosure-icon invisible col-start-1 row-start-1 size-3.5 group-hover/project:visible group-focus-within/project:visible", open && "rotate-90")} />
      </Collapsible.Trigger>
      {/* While the + and ... show, the name fades out under them instead of getting shorter.
          The open-menu check looks for an open menu button, since the folder toggle also has data-state=open. */}
      <span className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-[0.8125rem] font-medium group-hover/project:[mask-image:linear-gradient(to_left,transparent_60px,black_76px)] group-focus-within/project:[mask-image:linear-gradient(to_left,transparent_60px,black_76px)] group-has-[[aria-haspopup=menu][aria-expanded=true]]/project:[mask-image:linear-gradient(to_left,transparent_60px,black_76px)]"><span className="truncate">{project.name}</span></span>
      {!open && attention && <span className="pointer-events-none relative mr-1 transition-opacity duration-100 group-hover/project:opacity-0 group-focus-within/project:opacity-0 group-has-[[aria-haspopup=menu][aria-expanded=true]]/project:opacity-0"><StatusDot bee={attention} /></span>}
      {/* Actions fade in over the row's right end on hover or focus, and stay while the menu is open. */}
      <div className="pointer-events-none absolute top-0.5 right-1 flex items-center gap-1 opacity-0 transition-opacity duration-100 group-hover/project:pointer-events-auto group-hover/project:opacity-100 group-focus-within/project:pointer-events-auto group-focus-within/project:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100">
        <IconButton title={`New session in ${project.name}`} onClick={() => { setExpanded(true); onSession(newDraft(project.path)); }}><Plus /></IconButton>
        <ProjectMenu {...menu} />
      </div>
    </div></ProjectContextMenu>
    <Collapsible.Content className="hive-collapse"><SessionRail>
      {selected?.kind === "new" && <button type="button" aria-current="page" className="hive-session-hook relative mb-1 flex h-8 w-full items-center gap-2 rounded-md bg-sidebar-accent px-2 text-left text-[0.8125rem]" onClick={() => onSession(selected)}><Plus aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />New session</button>}
      <ProjectSessions path={project.path} bees={bees} selected={selected} showArchived={showArchived} onShowActive={() => setShowArchived(false)} query={query} onOpen={onSession} />
    </SessionRail></Collapsible.Content>
  </section></Collapsible.Root>;
}
