import type { ReactNode } from "react";
import { ArrowLeft, ChevronRight, PanelRightClose, Files, GitBranch, ListTodo, type LucideIcon } from "lucide-react";
import type { Project } from "../../../shared/bee";
import type { GitChange, GitCommit, GitStatus } from "../../../shared/git";
import type { Task, TaskSourceResult } from "../../../shared/tasks";
import { IconButton } from "./ProjectSessions";
import { changedFiles, SourceControl, type OpenChange } from "@/features/changes/Changes";
import { TaskList } from "@/features/tasks/Tasks";

export type SidebarTab = "changes" | "tasks" | "files" | null;

type Props = {
  onToggle: () => void;
  project: Project;
  taskDetail: ReactNode;
  changeDetail: ReactNode;
  fileDetail: ReactNode;
  tab: SidebarTab;
  onTab: (tab: SidebarTab) => void;
  tasks: TaskSourceResult[] | null;
  tasksLoading: boolean;
  tasksError: string;
  openTask: string | null; // the taskKey of the task in the inspector
  onOpenTask: (task: Task) => void;
  gitCwd: string; // where the Changes panel works: the project, or the open session's worktree
  git: GitStatus | null; // gitCwd's git status
  gitLog: GitCommit[];
  gitBranch: GitChange[]; // a worktree's commits since gitBase
  gitBase?: string; // set when gitCwd is a worktree
  openChange: OpenChange | null; // the changed file in the diff pane
  onOpenChange: (change: OpenChange) => void;
  onGitChanged: () => void;
};

// The right inspector owns both the lists and their details; chat remains alongside.
export function ProjectSidebar({
  onToggle, project, tab, onTab, tasks, tasksLoading, tasksError, openTask, onOpenTask,
  gitCwd, git, gitLog, gitBranch, gitBase, openChange, onOpenChange, onGitChanged,
  taskDetail, changeDetail, fileDetail,
}: Props) {
  const openCount = (tasks ?? []).reduce((n, s) => n + s.tasks.filter((t) => t.open).length, 0);

  return (
    <aside aria-label={`${project.name} inspector`} className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-sidebar">
      <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 border-b border-sidebar-border px-3">
        <span title={gitCwd} className="min-w-0 flex-1 truncate text-xs font-medium">{project.name}</span>
        <span className="electrobun-webkit-app-region-no-drag"><IconButton title="Close project inspector" onClick={onToggle}><PanelRightClose /></IconButton></span>
      </div>
      {tab === null ? (
        <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-6 py-8">
          <div className="mx-auto w-full max-w-72">
            <h2 className="mb-4 text-center text-sm font-medium">Open a panel</h2>
            <div className="space-y-1">
              <PanelButton label="Changes" icon={GitBranch} count={changedFiles(git, gitBranch)} onClick={() => onTab("changes")} />
              <PanelButton label="Tasks" icon={ListTodo} count={openCount} onClick={() => onTab("tasks")} />
              <PanelButton label="Files" icon={Files} onClick={() => onTab("files")} />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-sidebar-border px-3">
            <IconButton title="Back to panels" onClick={() => onTab(null)}><ArrowLeft /></IconButton>
            <h2 className="text-xs font-medium">{tab === "changes" ? "Changes" : tab === "tasks" ? "Tasks" : "Files"}</h2>
          </div>
          {tab === "files" && <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {fileDetail ?? <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
              <Files aria-hidden="true" className="size-6 text-muted-foreground" />
              <p className="text-sm font-medium">No file open</p>
              <p className="max-w-56 text-xs leading-relaxed text-muted-foreground">Open a file from the chat or Changes to read it here.</p>
            </div>}
          </div>}
          {tab === "changes" && <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {changeDetail ?? <SourceControl
              cwd={gitCwd}
              status={git}
              log={gitLog}
              branch={gitBranch}
              base={gitBase}
              open={openChange}
              onOpen={onOpenChange}
              onChanged={onGitChanged}
            />}
          </div>}
          {tab === "tasks" && <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {taskDetail ?? <TaskList
              cwd={project.path}
              sources={tasks}
              loading={tasksLoading}
              error={tasksError}
              selected={openTask}
              onSelect={onOpenTask}
            />}
          </div>}
        </div>
      )}
    </aside>
  );
}

type PanelButtonProps = { label: string; icon: LucideIcon; count?: number; onClick: () => void };

function PanelButton({ label, icon: Icon, count, onClick }: PanelButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="flex-1">{label}</span>
      {!!count && <span className="text-xs tabular-nums">{count}</span>}
      <ChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground/60" />
    </button>
  );
}
