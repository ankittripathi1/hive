import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, ExternalLink, FileText, GitBranch, Minus, Plus, Undo2, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import type { FileDiff } from "../../../shared/files";
import type { ChangeList, GitChange, GitCommit, GitStatus } from "../../../shared/git";
import { timeAgo } from "@/shared/format";
import { rpc } from "@/rpc";
import { DiffView, diffCounts } from "./DiffView";
import { SidebarFooterSection } from "@/shared/ui/sidebar-footer-section";
import { FileIcon } from "@/shared/FileIcon";

// A changed file shown in the diff pane: its path, and which list it's in,
// since a file can be staged, not staged and committed on the branch at once.
export type OpenChange = { path: string; list: ChangeList };

// One colored letter per status, like VS Code's source control list.
const STATUS: Record<GitChange["status"], { letter: string; label: string; className: string }> = {
  modified: { letter: "M", label: "Modified", className: "text-amber-600 dark:text-amber-400" },
  added: { letter: "A", label: "Added", className: "text-emerald-600 dark:text-emerald-400" },
  untracked: { letter: "U", label: "Untracked", className: "text-emerald-600 dark:text-emerald-400" },
  deleted: { letter: "D", label: "Deleted", className: "text-red-600 dark:text-red-400" },
  renamed: { letter: "R", label: "Renamed", className: "text-sky-600 dark:text-sky-400" },
  conflicted: { letter: "C", label: "Conflict", className: "text-red-600 dark:text-red-400" },
};

// How many files have changes: staged, not staged, or committed on a
// worktree's branch. A file in more than one list counts once.
export function changedFiles(status: GitStatus | null, branch: GitChange[] = []) {
  if (!status) return 0;
  return new Set([...status.staged, ...status.unstaged, ...branch].map((c) => c.path)).size;
}

type Props = {
  cwd: string; // the project folder, or the worktree of the open session
  status: GitStatus | null; // null until the first load ends
  log: GitCommit[];
  branch: GitChange[]; // committed on a worktree's branch since `base`
  base?: string; // set for a worktree: the branch it started from
  open: OpenChange | null; // the file in the diff pane
  onOpen: (change: OpenChange) => void;
  onChanged: () => void; // call after an action, to load the status again
};

// The source control in the project sidebar: the branch, a commit box, the
// staged and unstaged files with stage, unstage and discard buttons, and the
// recent commits. For a worktree session it also lists what the branch
// committed since its base, so its work can be reviewed before merging.
export function SourceControl({ cwd, status, log, branch, base, open, onOpen, onChanged }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Runs one git action, then reloads. Errors show under the commit button.
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  async function commit() {
    if (busy || !message.trim()) return;
    if (await run(() => rpc.request.gitCommit({ cwd, message }))) setMessage("");
  }

  if (!status) return <p role="status" className="px-2 py-4 text-sm text-muted-foreground">Loading…</p>;
  const { staged, unstaged } = status;
  const nothing = staged.length === 0 && unstaged.length === 0;
  const isOpen = (change: GitChange, list: ChangeList) => open?.path === change.path && open.list === list;

  return (
    <div className="flex h-full min-h-0 flex-col text-sm">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <div className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <GitBranch className="size-3.5 text-violet-600 dark:text-violet-400" />
          <span className="truncate font-medium text-foreground">{status.branch ?? "Detached HEAD"}</span>
          {base && <span className="shrink-0">from {base}</span>}
        </div>

        <div className="space-y-1.5 px-1">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void commit();
              }
            }}
            rows={2}
            placeholder="Message (⌘↵ to commit)"
            aria-label="Commit message"
            className="field-sizing-content max-h-40 min-h-14 w-full resize-none rounded-md border bg-background px-2.5 py-1.5 text-[0.8125rem] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button
            size="sm"
            className="w-full"
            disabled={busy || nothing || !message.trim()}
            title={staged.length ? "Commit the staged changes" : "Stage every change and commit it"}
            onClick={() => void commit()}
          >
            <Check /> {staged.length || nothing ? "Commit" : "Commit all"}
          </Button>
          {error && (
            <p role="alert" className="text-xs break-words whitespace-pre-wrap text-destructive">
              {error}
            </p>
          )}
        </div>

        {staged.length > 0 && (
          <Section
            title="Staged changes"
            count={staged.length}
            actions={
              <RowAction title="Unstage all" onClick={() => run(() => rpc.request.gitUnstage({ cwd, paths: staged.map((c) => c.path) }))}>
                <Minus />
              </RowAction>
            }
          >
            {staged.map((change) => (
              <ChangeRow key={change.path} change={change} active={isOpen(change, "staged")} onOpen={() => onOpen({ path: change.path, list: "staged" })}>
                <RowAction title="Unstage" onClick={() => run(() => rpc.request.gitUnstage({ cwd, paths: [change.path] }))}>
                  <Minus />
                </RowAction>
              </ChangeRow>
            ))}
          </Section>
        )}

        <Section
          title="Changes"
          count={unstaged.length}
          actions={
            unstaged.length > 0 && (
              <>
                <ConfirmAction title="Discard all changes" onConfirm={() => run(() => rpc.request.gitDiscard({ cwd, changes: unstaged }))} />
                <RowAction title="Stage all" onClick={() => run(() => rpc.request.gitStage({ cwd, paths: unstaged.map((c) => c.path) }))}>
                  <Plus />
                </RowAction>
              </>
            )
          }
        >
          {unstaged.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">{nothing ? "No changes." : "Everything is staged."}</p>}
          {unstaged.map((change) => (
            <ChangeRow key={change.path} change={change} active={isOpen(change, "unstaged")} onOpen={() => onOpen({ path: change.path, list: "unstaged" })}>
              {change.status !== "conflicted" && (
                <ConfirmAction title="Discard changes" onConfirm={() => run(() => rpc.request.gitDiscard({ cwd, changes: [change] }))} />
              )}
              <RowAction title="Stage" onClick={() => run(() => rpc.request.gitStage({ cwd, paths: [change.path] }))}>
                <Plus />
              </RowAction>
            </ChangeRow>
          ))}
        </Section>

        {base && (
          <Section title={`Committed since ${base}`} count={branch.length}>
            {branch.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">No commits on this branch yet.</p>}
            {branch.map((change) => (
              <ChangeRow key={change.path} change={change} active={isOpen(change, "branch")} onOpen={() => onOpen({ path: change.path, list: "branch" })} />
            ))}
          </Section>
        )}
      </div>
      <SidebarFooterSection title="Graph" count={log.length}>
        {log.length ? <CommitGraph log={log} /> : <p className="px-2 py-3 text-xs text-muted-foreground">No commits yet.</p>}
      </SidebarFooterSection>
    </div>
  );
}

type SectionProps = { title: string; count: number; actions?: React.ReactNode; children: React.ReactNode };

// A folding list with a title, a count, and buttons that show on hover.
function Section({ title, count, actions, children }: SectionProps) {
  const [open, setOpen] = useState(true);
  return (
    <section aria-label={title}>
      <div className="group flex h-7 items-center rounded-md pr-1 hover:bg-sidebar-accent/60">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-full min-w-0 flex-1 items-center gap-1 pl-1 text-left text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")} />
          <span className="truncate">{title}</span>
          <span className="ml-1 rounded-full bg-muted px-1.5 text-[0.625rem] leading-4 font-medium tracking-normal tabular-nums">{count}</span>
        </button>
        {actions && <span className="hidden items-center group-focus-within:flex group-hover:flex">{actions}</span>}
      </div>
      {open && <ul className="mt-px space-y-px">{children}</ul>}
    </section>
  );
}

type RowProps = { change: GitChange; active: boolean; onOpen: () => void; children?: React.ReactNode };

// One changed file: its icon, name and folder, and its status letter. The
// buttons in `children` show on hover, over the right end of the row.
function ChangeRow({ change, active, onOpen, children }: RowProps) {
  const slash = change.path.lastIndexOf("/");
  const name = change.path.slice(slash + 1);
  const folder = slash > 0 ? change.path.slice(0, slash) : "";
  const status = STATUS[change.status];
  return (
    <li className="group relative">
      <button
        type="button"
        title={`${change.oldPath ? `${change.oldPath} → ` : ""}${change.path} (${status.label})`}
        aria-current={active ? "true" : undefined}
        onClick={onOpen}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-md pr-2 pl-5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring",
          active && "bg-sidebar-accent",
          change.status === "deleted" && "[&_.name]:line-through",
        )}
      >
        <FileIcon path={change.path} />
        <span className="min-w-0 flex-1 truncate">
          <span className="name">{name}</span>
          {folder && <span className="ml-1.5 text-xs text-muted-foreground">{folder}</span>}
        </span>
        <span className={cn("w-3 shrink-0 text-center font-mono text-xs font-semibold", status.className)}>{status.letter}</span>
      </button>
      {children && (
        <span className="absolute inset-y-0 right-6 hidden items-center rounded-md bg-sidebar-accent group-focus-within:flex group-hover:flex">
          {children}
        </span>
      )}
    </li>
  );
}

// A small icon button in a row or section header.
function RowAction({ title, onClick, className, children }: { title: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "grid size-6 place-items-center rounded text-muted-foreground outline-none hover:bg-background/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
        className,
      )}
    >
      {children}
    </button>
  );
}

// A discard button that asks for a second click, since discarded work is gone.
// The first click turns it red for a few seconds.
function ConfirmAction({ title, onConfirm }: { title: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <RowAction
      title={armed ? `Click again: ${title.toLowerCase()}. This can't be undone.` : title}
      className={cn(armed && "bg-destructive/15 text-destructive hover:text-destructive")}
      onClick={() => {
        clearTimeout(timer.current);
        if (armed) {
          setArmed(false);
          onConfirm();
          return;
        }
        setArmed(true);
        timer.current = setTimeout(() => setArmed(false), 3000);
      }}
    >
      <Undo2 />
    </RowAction>
  );
}

// The recent commits on a line, newest first, with branch and tag chips.
function CommitGraph({ log }: { log: GitCommit[] }) {
  return (
    <>
      {log.map((commit, index) => (
        <li
          key={commit.hash}
          title={`${commit.hash.slice(0, 7)} · ${commit.author} · ${timeAgo(commit.time)}\n${commit.subject}`}
          className="relative flex h-7 items-center gap-1.5 pr-2 pl-6"
        >
          <span
            aria-hidden
            className={cn(
              "absolute left-[0.6875rem] w-px bg-violet-500/40",
              index === 0 ? "top-1/2" : "top-0",
              index === log.length - 1 ? "bottom-1/2" : "bottom-0",
            )}
          />
          <span
            aria-hidden
            className={cn(
              "absolute top-1/2 left-2 size-2 -translate-y-1/2 rounded-full ring-2 ring-sidebar",
              commit.head ? "bg-violet-500" : "bg-sky-500",
            )}
          />
          {commit.refs.map((ref) => (
            <span
              key={ref}
              className={cn(
                "shrink-0 rounded px-1 text-[0.625rem] leading-4 font-medium",
                ref.includes("/") ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "bg-violet-500/15 text-violet-700 dark:text-violet-300",
              )}
            >
              {ref}
            </span>
          ))}
          <span className="min-w-0 flex-1 truncate">{commit.subject}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{commit.author.split(" ")[0]}</span>
        </li>
      ))}
    </>
  );
}

// What each list's diff compares, for the diff pane's label.
const LIST_LABELS: Record<ChangeList, string> = { staged: "Staged", unstaged: "Not staged", branch: "Committed" };

type DetailProps = {
  cwd: string; // the folder the file's list came from
  change: GitChange;
  list: ChangeList;
  reloadKey: unknown; // changes when files change, to load the diff again
  onChanged: () => void;
  onClose: () => void;
  onOpenFile: () => void;
};

// The diff pane right of the chat: one file's staged, unstaged or branch
// diff, with buttons to stage or unstage it, open it in the editor, and close it.
export function ChangeDetail({ cwd, change, list, reloadKey, onChanged, onClose, onOpenFile }: DetailProps) {
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    rpc.request.gitFileDiff({ cwd, change, list }).then(
      (next) => {
        if (cancelled) return;
        setDiff(next);
        setError("");
      },
      (e) => !cancelled && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [cwd, change.path, change.oldPath, change.status, list, reloadKey]);

  async function toggleStage() {
    const paths = [change.path];
    await (list === "staged" ? rpc.request.gitUnstage({ cwd, paths }) : rpc.request.gitStage({ cwd, paths }));
    onChanged();
  }

  const slash = change.path.lastIndexOf("/");
  const counts = diff ? diffCounts(diff) : null;
  return (
    <aside aria-label={`Diff of ${change.path}`} className="hive-surface flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="electrobun-webkit-app-region-drag flex h-12 shrink-0 items-center gap-2 border-b border-border/60 pr-2 pl-3">
        <FileIcon path={change.path} />
        <span title={change.path} className="min-w-0 truncate rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="font-medium">{change.path.slice(slash + 1)}</span>
          {slash > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{change.path.slice(0, slash)}</span>}
        </span>
        <Button variant="ghost" size="icon-sm" className="electrobun-webkit-app-region-no-drag ml-auto shrink-0" title="Close diff" aria-label="Close diff" onClick={onClose}><X /></Button>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60 px-3 py-2">
        <span className="shrink-0 rounded bg-muted px-1.5 text-[0.6875rem] leading-5 text-muted-foreground">{LIST_LABELS[list]}</span>
        {counts && (
          <span className="shrink-0 font-mono text-xs">
            <span className="text-added">+{counts.add}</span> <span className="text-removed">−{counts.del}</span>
          </span>
        )}
        <div className="electrobun-webkit-app-region-no-drag ml-auto flex shrink-0 items-center gap-0.5">
          {list !== "branch" && change.status !== "conflicted" && (
            <Button variant="ghost" size="icon-sm" title={list === "staged" ? "Unstage" : "Stage"} aria-label={list === "staged" ? "Unstage" : "Stage"} onClick={() => void toggleStage()}>
              {list === "staged" ? <Minus /> : <Plus />}
            </Button>
          )}
          {change.status !== "deleted" && <Button variant="ghost" size="icon-sm" title="Preview file" aria-label="Preview file" onClick={onOpenFile}><FileText /></Button>}
          {change.status !== "deleted" && (
            <Button variant="ghost" size="icon-sm" title="Open in your editor" aria-label="Open in your editor" onClick={() => rpc.request.openInEditor({ path: `${cwd}/${change.path}` })}>
              <ExternalLink />
            </Button>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="p-4 text-sm text-destructive">Couldn't load the diff: {error}</p>
      ) : !diff ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <DiffView key={`${list}:${change.path}`} diff={diff} />
      )}
    </aside>
  );
}
