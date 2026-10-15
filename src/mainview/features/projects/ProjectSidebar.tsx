import { useState } from "react";
import { Tabs } from "radix-ui";
import { Plus, PanelLeftClose, PanelLeftOpen, MessageSquare, ListTodo, GitBranch } from "lucide-react";
import { cn } from "@/shared/utils";
import type { Bee, Project, ProviderInfo } from "../../../shared/bee";
import type { GitChange, GitCommit, GitStatus } from "../../../shared/git";
import type { Task, TaskSourceResult } from "../../../shared/tasks";
import { newDraft, type Selection } from "@/view";
import { IconButton, ProjectMenu, ProjectSessions } from "./ProjectSessions";
import { changedFiles, SourceControl, type OpenChange } from "@/features/changes/Changes";
import { ProjectBadge } from "@/shared/ProjectBadge";
import { TaskList } from "@/features/tasks/Tasks";

export type SidebarTab = "sessions" | "tasks" | "changes";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  project: Project;
  bees: Bee[]; // the project's worker bees
  providers: ProviderInfo[];
  selected: Selection | null; // the open session; null while a task is open
  onOpen: (selection: Selection) => void;
  onRemove: () => void;
  tab: SidebarTab;
  onTab: (tab: SidebarTab) => void;
  tasks: TaskSourceResult[] | null;
  tasksLoading: boolean;
  tasksError: string;
  openTask: string | null; // the taskKey of the task in the main area
  onOpenTask: (task: Task) => void;
  projectBranch: string | null; // the project folder's branch, for its sessions
  gitCwd: string; // where the Changes tab works: the project, or the open session's worktree
  git: GitStatus | null; // gitCwd's git status
  gitLog: GitCommit[];
  gitBranch: GitChange[]; // a worktree's commits since gitBase
  gitBase?: string; // set when gitCwd is a worktree
  openChange: OpenChange | null; // the changed file in the diff pane
  onOpenChange: (change: OpenChange) => void;
  onGitChanged: () => void;
};

// The column between the nav rail and the chat: the project's name with
// "new session" and its "..." menu, then tabs for its sessions, its tasks,
// and its source control.
export function ProjectSidebar({
  collapsed,
  onToggle,
  project,
  bees,
  providers,
  selected,
  onOpen,
  onRemove,
  tab,
  onTab,
  tasks,
  tasksLoading,
  tasksError,
  openTask,
  onOpenTask,
  projectBranch,
  gitCwd,
  git,
  gitLog,
  gitBranch,
  gitBase,
  openChange,
  onOpenChange,
  onGitChanged,
}: Props) {
  const [showArchived, setShowArchived] = useState(false);
  const archivedCount = bees.filter((b) => b.archived).length;
  const openCount = (tasks ?? []).reduce((n, s) => n + s.tasks.filter((t) => t.open).length, 0);

  if (collapsed) return (
    <aside aria-label={`${project.name} sidebar`} className="flex h-full flex-col items-center gap-3 bg-sidebar pb-3">
      <div className="electrobun-webkit-app-region-drag grid h-11 w-full shrink-0 place-items-center border-b border-sidebar-border">
        <span className="electrobun-webkit-app-region-no-drag"><IconButton title="Expand project sidebar" onClick={onToggle}><PanelLeftOpen /></IconButton></span>
      </div>
      <ProjectBadge name={project.name} path={project.path} />
      {([
        ["sessions", "Sessions", MessageSquare],
        ["tasks", "Tasks", ListTodo],
        ["changes", "Changes", GitBranch],
      ] as const).map(([value, label, Icon]) => (
        <button key={value} title={label} aria-label={label} aria-pressed={tab === value} onClick={() => { onTab(value); onToggle(); }} className={cn("grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring", tab === value && "bg-sidebar-accent text-foreground")}><Icon className="size-4" /></button>
      ))}
      <IconButton title="New session" onClick={() => onOpen(newDraft(project.path))}><Plus /></IconButton>
    </aside>
  );

  return (
    <aside aria-label={`${project.name} sidebar`} className="flex h-full min-w-0 flex-col bg-sidebar">
      <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 border-b border-sidebar-border pr-2 pl-3">
        <ProjectBadge name={project.name} path={project.path} />
        <span title={project.path} className="min-w-0 flex-1 truncate text-[0.8125rem]">
          {project.name}
        </span>
        <span className="electrobun-webkit-app-region-no-drag flex items-center gap-0.5">
          <IconButton title="Collapse project sidebar" onClick={onToggle}><PanelLeftClose /></IconButton>
          <IconButton title="New session" onClick={() => onOpen(newDraft(project.path))}>
            <Plus />
          </IconButton>
          <ProjectMenu
            project={project}
            archivedCount={archivedCount}
            showArchived={showArchived}
            onToggleArchived={() => setShowArchived((s) => !s)}
            onOpen={onOpen}
            onRemove={onRemove}
          />
        </span>
      </div>

      <Tabs.Root value={tab} onValueChange={(value) => {
        if (value === "sessions" || value === "tasks" || value === "changes") onTab(value);
      }} className="flex min-h-0 flex-1 flex-col">
        <Tabs.List aria-label="Sidebar" className="flex h-9 shrink-0 items-center border-b border-border/60 px-2">
          <div className="hive-sidebar-tabs relative grid h-7 w-full grid-cols-3 gap-1" data-active={tab}>
            <span aria-hidden="true" className="hive-sidebar-tab-indicator pointer-events-none absolute inset-y-0 left-0 rounded-md bg-sidebar-accent" />
            <TabButton value="sessions" label="Sessions" />
            <TabButton
              value="tasks"
              label="Tasks"
              count={openCount}
              countClassName="text-emerald-600 dark:text-emerald-400"
            />
            <TabButton
              value="changes"
              label="Changes"
              count={changedFiles(git, gitBranch)}
              countClassName="text-sky-600 dark:text-sky-400"
            />
          </div>
        </Tabs.List>

        <Tabs.Content value="sessions" className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5 outline-none">
          <ProjectSessions
            path={project.path}
            bees={bees}
            selected={selected}
            showArchived={showArchived}
            providers={providers}
            branch={projectBranch}
            onOpen={onOpen}
          />
        </Tabs.Content>
        <Tabs.Content value="changes" className="min-h-0 flex-1 overflow-hidden outline-none">
          <SourceControl
            cwd={gitCwd}
            status={git}
            log={gitLog}
            branch={gitBranch}
            base={gitBase}
            open={openChange}
            onOpen={onOpenChange}
            onChanged={onGitChanged}
          />
        </Tabs.Content>
        <Tabs.Content value="tasks" className="min-h-0 flex-1 overflow-hidden outline-none">
          <TaskList
            cwd={project.path}
            sources={tasks}
            loading={tasksLoading}
            error={tasksError}
            selected={openTask}
            onSelect={onOpenTask}
          />
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

type TabProps = { value: SidebarTab; label: string; count?: number; countClassName?: string };

// Keep all three labels visible in the sidebar at its minimum width, even with large counts.
function TabButton({ value, label, count, countClassName }: TabProps) {
  const description = count ? `${label} (${count})` : label;
  return (
    <Tabs.Trigger
      value={value}
      aria-label={description}
      title={description}
      className="relative flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-0.5 text-xs whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent/50 hover:text-foreground data-[state=active]:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:text-foreground"
    >
      {label}
      {!!count && <span aria-hidden="true" className={cn("shrink-0 text-[0.6875rem] tabular-nums", countClassName)}>{count > 99 ? "99+" : count}</span>}
    </Tabs.Trigger>
  );
}
