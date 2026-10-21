import { useState, type ReactNode } from "react";
import { ChevronRight, Crown, FileText, Folder, FolderOpen, NotebookPen, PanelLeftClose, PanelLeftOpen, Plus, Settings } from "lucide-react";
import { Collapsible, Tooltip } from "radix-ui";
import { cn } from "@/shared/utils";
import type { Bee, PlanLimits, Project } from "../../../shared/bee";
import { newDraft, type Selection, type View } from "@/view";
import { IconButton, ProjectMenu, ProjectSessions } from "@/features/projects/ProjectSessions";
import { PlanUsage } from "./PlanUsage";
import { ProjectBadge } from "@/shared/ProjectBadge";
import { SessionRail } from "@/features/projects/SessionRail";
import { StatusDot } from "@/shared/StatusDot";
import { SidebarTooltip } from "@/shared/ui/sidebar-tooltip";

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
};

// Both rail sizes share the same actions and order. Only their labels change.
// Open, its top row holds the traffic lights, back/forward and the collapse
// button. Collapsed, the window bar takes that row and the expand button
// becomes the rail's first icon.
export function NavRail({ collapsed, onToggle, windowControls, view, onView, queen, queenOpen, onOpenQueen, projects, bees, onOpenProject, onOpenSession, onRemoveProject, selected, limits, onAddProject }: Props) {
  const activePath = view.kind === "project" ? view.path : null;
  const working = (path: string) =>
    bees.find((b) => b.role === "worker" && b.cwd === path && !b.archived && (b.busy || b.permissionRequests.length > 0));

  return (
    <Tooltip.Provider delayDuration={250}>
      <nav aria-label="Main navigation" className="flex h-full min-w-0 flex-col bg-sidebar text-sidebar-foreground">
        {!collapsed && (
          <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center pr-2 pl-20 border-b border-sidebar-border">
            <div className="electrobun-webkit-app-region-no-drag flex items-center gap-0.5">{windowControls}</div>
            <button aria-label="Collapse sidebar" title="Collapse sidebar (⌘B)" aria-expanded onClick={onToggle} className="hive-window-button electrobun-webkit-app-region-no-drag ml-auto">
              <PanelLeftClose className="size-4" />
            </button>
          </div>
        )}
        <div className={cn("space-y-0.5 px-2", collapsed ? "pt-3" : "pt-2")}>
          {collapsed && (
            <NavItem label="Expand sidebar (⌘B)" collapsed active={false} onClick={onToggle}>
              <PanelLeftOpen className="text-muted-foreground" />
            </NavItem>
          )}
          <NavItem label="Queen Bee" collapsed={collapsed} active={queenOpen} onClick={onOpenQueen} status={queen && (!collapsed || queen.busy || queen.permissionRequests.length > 0) && <StatusDot bee={queen} />}>
            <Crown className="text-primary" />
          </NavItem>
          <NavItem label="Notes" collapsed={collapsed} active={view.kind === "notes"} onClick={() => onView({ kind: "notes" })}>
            <NotebookPen className="text-violet-600 dark:text-violet-400" />
          </NavItem>
          <NavItem label="Docs" collapsed={collapsed} active={view.kind === "docs"} onClick={() => onView({ kind: "docs" })}>
            <FileText className="text-sky-600 dark:text-sky-400" />
          </NavItem>
        </div>

        {collapsed ? (
          <div className="mx-auto my-3 h-px w-5 shrink-0 bg-sidebar-border" />
        ) : (
          <div className="mx-2 mt-2 mb-0.5 flex h-6 shrink-0 items-center justify-between pl-2">
            <span className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground">Projects</span>
            <button type="button" aria-label="Add project" title="Add project" onClick={onAddProject} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <Plus className="size-4" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Projects">
          {!collapsed && projects.length === 0 && (
            <button className="w-full rounded-md px-2.5 py-2 text-left text-xs text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={onAddProject}>Add your first project</button>
          )}
          <div className={cn(collapsed ? "space-y-0.5" : "space-y-2")}>
            {projects.map((project) => {
              const bee = working(project.path);
              return (
                collapsed ? <NavItem key={project.path} label={project.name} tooltip={`${project.name} · ${project.path}`} collapsed active={activePath === project.path} onClick={() => onOpenProject(project.path)} status={bee && <StatusDot bee={bee} />}>
                  <ProjectBadge name={project.name} path={project.path} className="size-5" />
                </NavItem> : <ProjectTree
                  key={project.path}
                  project={project}
                  bees={bees.filter((b) => b.role === "worker" && b.cwd === project.path)}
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
              <button type="button" aria-label="Add project" onClick={onAddProject} className="mx-auto mt-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <Plus className="size-4" />
              </button>
            </SidebarTooltip>
          )}
        </div>

        <div className="mx-2 shrink-0 space-y-0.5 border-t border-sidebar-border/60 pt-2 pb-2">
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
          "relative flex shrink-0 items-center rounded-md text-left text-[0.8125rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&>svg]:shrink-0",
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
function ProjectTree({ project, bees, selected, onOpen, onSession, onRemove }: {
  project: Project; bees: Bee[]; selected: Selection | null;
  onOpen: () => void; onSession: (selection: Selection) => void; onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const attention = bees.find((bee) => !bee.archived && bee.permissionRequests.length > 0)
    ?? bees.find((bee) => !bee.archived && (bee.busy || bee.compacting));
  const FolderIcon = expanded ? FolderOpen : Folder;
  return <Collapsible.Root asChild open={expanded} onOpenChange={setExpanded}><section aria-label={`${project.name} sessions`}>
    <div className={cn("hive-project-heading group/project relative flex h-8 min-w-0 items-center gap-1 rounded-md", selected ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/50")}>
      <SidebarTooltip label={project.path}><button type="button" onClick={onOpen} aria-label={`Open ${project.name}`} className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring" /></SidebarTooltip>
      <Collapsible.Trigger aria-label={`${expanded ? "Collapse" : "Expand"} ${project.name}`} className="relative grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        {/* One icon: the folder, which turns into the chevron on hover or focus. */}
        <FolderIcon className="col-start-1 row-start-1 size-4 group-hover/project:invisible group-focus-within/project:invisible" />
        <ChevronRight className={cn("hive-disclosure-icon invisible col-start-1 row-start-1 size-3.5 group-hover/project:visible group-focus-within/project:visible", expanded && "rotate-90")} />
      </Collapsible.Trigger>
      <span className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-[0.8125rem] font-medium"><span className="truncate">{project.name}</span></span>
      {!expanded && attention && <span className="pointer-events-none relative"><StatusDot bee={attention} /></span>}
      {/* Actions show on hover or focus, and stay while the menu is open. */}
      <div className="relative hidden shrink-0 items-center gap-1 group-hover/project:flex group-focus-within/project:flex has-[[data-state=open]]:flex">
        <IconButton title={`New session in ${project.name}`} onClick={() => { setExpanded(true); onSession(newDraft(project.path)); }}><Plus /></IconButton>
        <ProjectMenu project={project} archivedCount={bees.filter((bee) => bee.archived).length} showArchived={showArchived} onToggleArchived={() => { setShowArchived((value) => !value); setExpanded(true); }} onOpen={onSession} onRemove={onRemove} />
      </div>
    </div>
    <Collapsible.Content className="hive-collapse"><SessionRail>
      {selected?.kind === "new" && <button type="button" aria-current="page" className="hive-session-hook relative mb-1 flex h-8 w-full items-center gap-2 rounded-md bg-sidebar-accent px-2 text-left text-[0.8125rem]" onClick={() => onSession(selected)}><Plus aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />New session</button>}
      <ProjectSessions path={project.path} bees={bees} selected={selected} showArchived={showArchived} onOpen={onSession} />
    </SessionRail></Collapsible.Content>
  </section></Collapsible.Root>;
}
