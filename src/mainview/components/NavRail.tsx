import { Crown, FileText, NotebookPen, Plus, Settings, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip } from "radix-ui";
import { cn } from "@/lib/utils";
import type { Bee, PlanLimits, Project } from "../../shared/bee";
import type { View } from "../view";
import { PlanUsage } from "./PlanUsage";
import { ProjectBadge } from "./ProjectBadge";
import { StatusDot } from "./StatusDot";
import { SidebarTooltip } from "./ui/sidebar-tooltip";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  view: View;
  onView: (view: View) => void;
  queen?: Bee;
  queenOpen: boolean; // the Queen's tab is the one showing
  onOpenQueen: () => void;
  projects: Project[];
  bees: Bee[];
  onOpenProject: (path: string) => void;
  limits: PlanLimits[];
  onAddProject: () => void;
};

// Both rail sizes share the same actions and order. Only their labels change.
export function NavRail({ collapsed, onToggle, view, onView, queen, queenOpen, onOpenQueen, projects, bees, onOpenProject, limits, onAddProject }: Props) {
  const activePath = view.kind === "project" ? view.path : null;
  const working = (path: string) =>
    bees.find((b) => b.role === "worker" && b.cwd === path && !b.archived && (b.busy || b.permissionRequests.length > 0));

  return (
    <Tooltip.Provider delayDuration={250}>
      <nav aria-label="Main navigation" className="flex h-full min-w-0 flex-col bg-sidebar text-sidebar-foreground">
        {/* Keep this strip clear for the native window controls when collapsed. */}
        <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center justify-end px-2">
          {!collapsed && (
            <button type="button" title="Collapse sidebar (⌘B)" aria-label="Collapse sidebar" aria-expanded={true} onClick={onToggle} className="electrobun-webkit-app-region-no-drag grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>
        <div className="space-y-0.5 px-2">
          {collapsed && (
            <SidebarTooltip label="Expand sidebar (⌘B)">
              <button type="button" aria-label="Expand sidebar" aria-expanded={false} onClick={onToggle} className="mx-auto mb-2 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
                <PanelLeftOpen className="size-4" />
              </button>
            </SidebarTooltip>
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
          <div className="mx-2 mt-4 mb-1 flex h-7 shrink-0 items-center justify-between pl-2.5">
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
          <div className="space-y-0.5">
            {projects.map((project) => {
              const bee = working(project.path);
              return (
                <NavItem key={project.path} label={project.name} tooltip={`${project.name} · ${project.path}`} collapsed={collapsed} active={activePath === project.path} onClick={() => onOpenProject(project.path)} status={bee && <StatusDot bee={bee} />}>
                  <ProjectBadge name={project.name} path={project.path} className={collapsed ? "size-6 rounded-md text-xs" : "size-5"} />
                </NavItem>
              );
            })}
          </div>
          {collapsed && (
            <SidebarTooltip label="Add project">
              <button type="button" aria-label="Add project" onClick={onAddProject} className="mx-auto mt-1 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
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
          "relative flex shrink-0 items-center rounded-md text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&>svg]:shrink-0",
          collapsed ? "mx-auto size-9 justify-center [&>svg]:size-[1.125rem]" : "h-9 w-full gap-2.5 px-2.5 [&>svg]:size-4",
          active ? "bg-sidebar-accent font-medium text-sidebar-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        {active && <span aria-hidden="true" className="absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-full bg-primary" />}
        {children}
        {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
        {status && <span className={collapsed ? "absolute top-0.5 right-0.5 rounded-full bg-sidebar p-0.5" : "ml-auto flex shrink-0"}>{status}</span>}
      </button>
    </SidebarTooltip>
  );
}
