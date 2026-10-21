import { TASK_DRAG_TYPE, taskAttachment, taskPrompt } from "./taskAttachment";
import { useContext, useState } from "react";
import { Ban, Bot, Bug, ChevronRight, CircleCheck, CircleDot, CircleHelp, ExternalLink, FileText, ListTodo, LoaderCircle, Search, Sparkles, Tag, UserRound, Play, ArrowLeft, type LucideIcon } from "lucide-react";
import { Chip } from "@/shared/ui/chip";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import type { Task, TaskSourceResult } from "../../../shared/tasks";
import { rpc } from "@/rpc";
import { SidebarFooterSection } from "@/shared/ui/sidebar-footer-section";
import { OpenFileContext } from "@/features/files/FilePreview";
import { Markdown } from "@/shared/Markdown";

type ListProps = {
  cwd: string;
  sources: TaskSourceResult[] | null; // null until the first load ends
  loading: boolean;
  error: string;
  selected: string | null; // the taskKey of the open task
  onSelect: (task: Task) => void;
};

// A project's tasks in its sidebar: an Open section, then a Closed one that
// starts folded. Each lists every source. Picking a task opens it in the
// right inspector. The list reloads by itself, so there's no refresh button.
export function TaskList({ cwd, sources, loading, error, selected, onSelect }: ListProps) {
  const all = (sources ?? []).flatMap((s) => s.tasks);
  const openCount = all.filter((t) => t.open).length;

  if (sources === null || sources.length === 0) {
    return (
      <div className="text-sm">
        {error && <LoadError error={error} />}
        {sources === null ? (
          !error && <p role="status" className="px-2 py-4 text-muted-foreground">Loading…</p>
        ) : (
          <div className="space-y-1 px-2 py-4 text-muted-foreground">
            <p>No Tatr tasks or GitHub issues here.</p>
            <p className="text-xs">
              Run <code className="rounded bg-muted px-1 font-mono">tatr init</code>, or add a github.com remote.
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col text-sm">
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {error && <LoadError error={error} />}
        <StateSection open title="Open" count={openCount} loading={loading}>
          {sources.map((source) => (
            <SourceList cwd={cwd} key={source.source} source={source} show="open" showHeading={sources.length > 1} selected={selected} onSelect={onSelect} />
          ))}
        </StateSection>
      </div>
      <SidebarFooterSection title="Closed" count={all.length - openCount}>
        {sources.map((source) => (
          <SourceList cwd={cwd} key={source.source} source={source} show="closed" showHeading={sources.length > 1} selected={selected} onSelect={onSelect} />
        ))}
      </SidebarFooterSection>
    </div>
  );
}

function LoadError({ error }: { error: string }) {
  return (
    <p role="alert" className="px-2 py-2 text-xs break-words text-destructive">
      Couldn't load tasks: {error}
    </p>
  );
}

type StateSectionProps = { open: boolean; title: string; count: number; loading?: boolean; children: React.ReactNode };

// A folding section for the open or the closed tasks. `open` is how it starts.
function StateSection({ open: startOpen, title, count, loading, children }: StateSectionProps) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section aria-label={`${title} tasks`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-7 w-full items-center gap-1 rounded-md pl-1 text-left text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")} />
        {title}
        <span className="ml-1 rounded-full bg-muted px-1.5 text-[0.625rem] leading-4 font-medium tracking-normal tabular-nums">{count}</span>
        {loading && <LoaderCircle aria-label="Loading" className="ml-auto mr-2 size-3 animate-spin" />}
      </button>
      {open && <div className="mt-px">{children}</div>}
    </section>
  );
}

type SourceListProps = {
  cwd: string;
  source: TaskSourceResult;
  show: "open" | "closed";
  showHeading: boolean; // only when the project has more than one source
  selected: string | null;
  onSelect: (task: Task) => void;
};

// One source's open or closed tasks.
function SourceList({ cwd, source, show, showHeading, selected, onSelect }: SourceListProps) {
  const visible = source.tasks.filter((t) => t.open === (show === "open"));
  if (!source.error && visible.length === 0 && showHeading) return null;
  return (
    <div className="mb-2">
      {showHeading && (
        <h3 className="flex items-center gap-1.5 px-2 pt-1 pb-0.5 text-xs text-muted-foreground">
          <SourceIcon source={source.source} />
          {source.name}
        </h3>
      )}
      {source.error && (
        <p role="alert" className="px-2 py-1 text-xs break-words text-destructive">
          {source.name}: {source.error}
        </p>
      )}
      {!source.error && visible.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Nothing {show}.</p>}
      <ul className="space-y-px">
        {visible.map((task) => {
          const active = selected === taskKey(task);
          return (
            <li key={task.id}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                draggable
                title="Drag to the composer to attach this task"
                onDragStart={(event) => {
                  const attachment = taskAttachment(cwd, task);
                  event.dataTransfer.effectAllowed = "copy";
                  event.dataTransfer.setData(TASK_DRAG_TYPE, JSON.stringify(attachment));
                  event.dataTransfer.setData("text/plain", attachment.ref);
                }}
                onClick={() => onSelect(task)}
                className={cn(
                  "flex w-full cursor-grab items-start gap-2 rounded-md active:cursor-grabbing px-2 py-1.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring",
                  active && "bg-sidebar-accent",
                )}
              >
                <TaskStateIcon open={task.open} className="mt-0.5" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn("line-clamp-2", !task.open && "text-muted-foreground")}>{task.title}</span>
                  <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    {task.source === "github" ? <span className="tabular-nums">#{task.id}</span> : <TatrPriority task={task} />}
                    {task.tags.map((tag) => <TaskTag key={tag} tag={tag} />)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {source.partial && show === "open" && (
        <p className="px-2 pt-1 text-xs text-muted-foreground">Showing the newest {visible.length}. There are more.</p>
      )}
    </div>
  );
}

// Green for an open task, purple for a closed one.
function TaskStateIcon({ open, className }: { open: boolean; className?: string }) {
  return open ? (
    <CircleDot aria-label="Open" className={cn("size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400", className)} />
  ) : (
    <CircleCheck aria-label="Closed" className={cn("size-3.5 shrink-0 text-violet-600 dark:text-violet-400", className)} />
  );
}

// A small icon for where tasks come from.
function SourceIcon({ source }: { source: Task["source"] }) {
  return source === "github" ? (
    <CircleDot className="size-3 text-sky-600 dark:text-sky-400" />
  ) : (
    <ListTodo className="size-3 text-amber-600 dark:text-amber-400" />
  );
}

type DetailProps = {
  task: Task;
  cwd: string;
  onStart: (prompt: string) => void; // opens a new session with this first message
  onClose: () => void;
};

// The open task in the right inspector, with buttons to open
// it at its source and to start a session on it.
export function TaskDetail({ task, cwd, onStart, onClose }: DetailProps) {
  const openFile = useContext(OpenFileContext);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="electrobun-webkit-app-region-drag flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
        <Button variant="ghost" size="icon-sm" title="Back to tasks" aria-label="Back to tasks" className="electrobun-webkit-app-region-no-drag" onClick={onClose}><ArrowLeft /></Button>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {task.source === "github" ? `Issue #${task.id}` : task.id}
        </span>
        <div className="electrobun-webkit-app-region-no-drag flex items-center gap-1">
          {task.url ? (
            <Button variant="ghost" size="sm" onClick={() => rpc.request.openExternal({ url: task.url! })}>
              <ExternalLink /> Open on GitHub
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => openFile ? openFile({ path: tatrFile(cwd, task) }) : rpc.request.openInEditor({ path: tatrFile(cwd, task) })}>
              <FileText /> Open file
            </Button>
          )}
          <Button size="sm" title="Open a new session in this project with the task as its first message" onClick={() => onStart(taskPrompt(cwd, task))}>
            <Play /> Start session
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl break-words px-5 py-6">
          <h1 className="font-heading text-2xl leading-tight font-semibold">{task.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                task.open ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-violet-500/15 text-violet-700 dark:text-violet-300",
              )}
            >
              <TaskStateIcon open={task.open} className="text-current dark:text-current" />
              {task.open ? "Open" : "Closed"}
            </span>
            <TatrPriority task={task} />
            {task.tags.map((tag) => <TaskTag key={tag} tag={tag} />)}
          </div>
          {/* The same page styles as a note's preview. */}
          <div className="mt-8 text-[15px] [&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:text-2xl [&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:text-xl [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-lg [&_li]:leading-relaxed [&_p]:mb-3 [&_pre]:text-[13px]">
            {task.body ? <Markdown>{task.body}</Markdown> : <p className="text-muted-foreground">No description.</p>}
          </div>
        </article>
      </div>
    </div>
  );
}

// Keep type and triage labels consistent in the sidebar and task detail.
const taskTagStyles: Record<string, { icon: LucideIcon; className: string } | undefined> = {
  feat: { icon: Sparkles, className: "border-sky-500/25 text-sky-700 dark:text-sky-300" },
  bug: { icon: Bug, className: "border-red-500/25 text-red-700 dark:text-red-300" },
  "needs-triage": { icon: Search, className: "border-amber-500/25 text-amber-800 dark:text-amber-300" },
  "needs-info": { icon: CircleHelp, className: "border-orange-500/25 text-orange-800 dark:text-orange-300" },
  "ready-for-agent": { icon: Bot, className: "border-emerald-500/25 text-emerald-700 dark:text-emerald-300" },
  "ready-for-human": { icon: UserRound, className: "border-violet-500/25 text-violet-700 dark:text-violet-300" },
  wontfix: { icon: Ban, className: "border-border text-muted-foreground" },
};

function TaskTag({ tag }: { tag: string }) {
  const style = Object.hasOwn(taskTagStyles, tag) ? taskTagStyles[tag] : undefined;
  const Icon = style?.icon ?? Tag;
  return (
    <Chip title={tag} className={cn("max-w-full min-w-0", style?.className)}>
      <Icon aria-hidden="true" className="shrink-0" />
      <span className="truncate">{tag}</span>
    </Chip>
  );
}

// A Tatr task's priority, like "P200". Nothing when it has none.
function TatrPriority({ task }: { task: Task }) {
  if (task.priority === undefined) return null;
  return <span className="tabular-nums">P{task.priority}</span>;
}

// Unique across sources, since a Tatr id and an issue number could match.
export function taskKey(task: Task): string {
  return `${task.source}:${task.id}`;
}

// The TASK.md file of a Tatr task.
function tatrFile(cwd: string, task: Task): string {
  return `${cwd}/tasks/${task.id}/TASK.md`;
}
