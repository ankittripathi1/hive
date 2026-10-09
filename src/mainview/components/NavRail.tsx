import { Crown, FileText, NotebookPen, Plus, Settings, PanelLeftClose, PanelLeftOpen, Folder } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bee, PlanLimits, Project } from "../../shared/bee";
import type { Selection, View } from "../view";
import { Honeycomb } from "./Honeycomb";
import { PlanUsage } from "./PlanUsage";
import { ProjectTree } from "./ProjectTree";
import { StatusDot } from "./StatusDot";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  view: View;
  onView: (view: View) => void;
  queen?: Bee;
  projects: Project[];
  bees: Bee[];
  selection: Selection | null; // what's open in the project that's showing
  onOpen: (path: string, selection: Selection) => void; // opens a session or a new one in a project
  limits: PlanLimits[];
  onAddProject: () => void;
  onRemoveProject: (path: string) => void;
};

// The left column: the Queen, notes and docs, the user's projects as a tree
// of their sessions, and at the bottom the plan limits and settings. The top strip is where the window
// is dragged from, with room for the traffic lights. Collapsed, it shows only
// icons, and the width animates between the two.
export function NavRail({
  collapsed,
  onToggle,
  view,
  onView,
  queen,
  projects,
  bees,
  selection,
  onOpen,
  limits,
  onAddProject,
  onRemoveProject,
}: Props) {
  return (
    <nav aria-label="Main navigation" className={cn("hive-rail shrink-0 border-r bg-sidebar text-sidebar-foreground", collapsed ? "w-20" : "w-64")}>
      {collapsed ? (
        <div key="collapsed" className="hive-rail-content flex h-full w-20 flex-col items-center gap-2 px-3 pt-11 pb-3">
          <button title="Expand sidebar (⌘B)" aria-label="Expand sidebar" aria-expanded={false} onClick={onToggle} className="mb-2 rounded-md p-2 text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"><PanelLeftOpen className="size-4" /></button>
          <NavItem title="Queen Bee" active={view.kind === "queen"} onClick={() => onView({ kind: "queen" })} className="justify-center"><Crown className="size-4 text-primary" /></NavItem>
          <NavItem title="Notes" active={view.kind === "notes"} onClick={() => onView({ kind: "notes" })} className="justify-center"><NotebookPen className="size-4" /></NavItem>
          <NavItem title="Docs" active={view.kind === "docs"} onClick={() => onView({ kind: "docs" })} className="justify-center"><FileText className="size-4" /></NavItem>
          <NavItem title="Show projects" active={view.kind === "project"} onClick={onToggle} className="justify-center"><Folder className="size-4" /></NavItem>
          <div className="flex-1" />
          <NavItem title="Settings" active={view.kind === "settings"} onClick={() => onView({ kind: "settings" })} className="justify-center"><Settings className="size-4" /></NavItem>
        </div>
      ) : (
        <div key="expanded" className="hive-rail-content flex h-full w-64 flex-col">
          <div className="electrobun-webkit-app-region-drag relative shrink-0 px-4 pt-11 pb-3">
            <Honeycomb className="pointer-events-none absolute top-6 right-2 h-14 w-20 opacity-20" />
            <div className="relative flex items-center gap-2.5">
              <HiveMark />
              <span className="font-heading text-xl font-semibold tracking-tight">Hive</span>
              <button title="Collapse sidebar (⌘B)" aria-label="Collapse sidebar" aria-expanded={true} onClick={onToggle} className="electrobun-webkit-app-region-no-drag ml-auto rounded-md p-2 text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"><PanelLeftClose className="size-4" /></button>
            </div>
          </div>

          <div className="space-y-0.5 px-2">
            <NavItem active={view.kind === "queen"} onClick={() => onView({ kind: "queen" })}>
              <Crown className="size-4 text-primary" />
              <span className="flex-1">Queen Bee</span>
              {queen && <StatusDot bee={queen} />}
            </NavItem>
            <NavItem active={view.kind === "notes"} onClick={() => onView({ kind: "notes" })}>
              <NotebookPen className="size-4 text-muted-foreground" />
              <span className="flex-1">Notes</span>
            </NavItem>
            <NavItem active={view.kind === "docs"} onClick={() => onView({ kind: "docs" })}>
              <FileText className="size-4 text-muted-foreground" />
              <span className="flex-1">Docs</span>
            </NavItem>
          </div>

          <div className="mt-5 flex items-center justify-between px-4 pb-1">
            <span className="text-[0.6875rem] font-medium tracking-widest text-muted-foreground uppercase">
              Projects
            </span>
            <button
              className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              title="Add a project folder"
              aria-label="Add a project folder"
              onClick={onAddProject}
            >
              <Plus className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2">
            {projects.length === 0 && (
              <button
                className="w-full px-2 py-2 text-left text-sm text-muted-foreground hover:text-foreground"
                onClick={onAddProject}
              >
                Add a project folder
              </button>
            )}
            <ProjectTree
              projects={projects}
              workers={bees.filter((b) => b.role === "worker")}
              activePath={view.kind === "project" ? view.path : null}
              selection={selection}
              onOpen={onOpen}
              onRemoveProject={onRemoveProject}
            />
          </div>

          <div className="space-y-2 border-t px-2 pt-2 pb-3">
            <PlanUsage limits={limits} />
            <NavItem active={view.kind === "settings"} onClick={() => onView({ kind: "settings" })}>
              <Settings className="size-4 text-muted-foreground" />
              <span className="flex-1">Settings</span>
            </NavItem>
          </div>
        </div>
      )}
    </nav>
  );
}

// Hive's logo: a honey hexagon with a small hole, like one cell of a comb.
function HiveMark() {
  return (
    <span className="hex grid h-6 w-[22px] place-items-center bg-[#c27408]">
      <span className="hex h-2.5 w-[9px] bg-sidebar" />
    </span>
  );
}

type NavItemProps = {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
};

// One row in the nav rail. The active row is highlighted.
function NavItem({ active, onClick, children, className, title }: NavItemProps) {
  return (
    <button
      title={title}
      aria-label={title}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-sidebar-accent",
        active && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[0_1px_0_var(--border)]",
        className,
      )}
    >
      {children}
    </button>
  );
}
