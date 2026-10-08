import { Crown, FolderPlus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Bee, PlanLimits, Project } from "../../shared/bee";

// What the main pane shows: an existing bee, or a new session about to start in a folder.
export type Selection = { kind: "bee"; beeId: string } | { kind: "new"; cwd: string };

type Props = {
  projects: Project[];
  bees: Bee[];
  queen?: Bee;
  onOpenQueen: () => void;
  limits: PlanLimits[];
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
  onAddProject: () => void;
  onRemoveProject: (path: string) => void;
};

// Left column: the Queen on top, the projects the user added with their
// sessions, and the plan limits at the bottom.
export function Sidebar({
  projects,
  bees,
  queen,
  onOpenQueen,
  limits,
  selection,
  onSelect,
  onAddProject,
  onRemoveProject,
}: Props) {
  const beesByCwd = new Map<string, Bee[]>();
  for (const b of bees) {
    // Archived bees (like merged ones) keep their transcript but leave the list.
    if (b.role === "worker" && !b.archived) beesByCwd.set(b.cwd, [...(beesByCwd.get(b.cwd) ?? []), b]);
  }
  const queenActive = !!queen && selection?.kind === "bee" && selection.beeId === queen.id;

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r">
      <div className="border-b p-3">
        <button
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
            queenActive && "bg-muted",
          )}
          onClick={onOpenQueen}
        >
          <Crown className="size-4 text-amber-400" />
          <span className="flex-1 font-medium">Queen</span>
          {queen && <StatusDot bee={queen} />}
        </button>
      </div>
      <div className="flex items-center justify-between px-5 pt-3 pb-1">
        <span className="text-xs font-medium text-muted-foreground uppercase">Projects</span>
        <Button variant="ghost" size="sm" onClick={onAddProject}>
          <FolderPlus className="size-4" />
          Add
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-1 p-3 pt-0 text-sm">
          {projects.length === 0 && (
            <p className="px-2 py-4 text-muted-foreground">Add a project folder to start a session in it.</p>
          )}
          {projects.map((project) => (
            <ProjectRow
              key={project.path}
              project={project}
              bees={beesByCwd.get(project.path) ?? []}
              selection={selection}
              onSelect={onSelect}
              onRemove={() => onRemoveProject(project.path)}
            />
          ))}
        </div>
      </div>
      <LimitsFooter limits={limits} />
    </aside>
  );
}

type ProjectRowProps = {
  project: Project;
  bees: Bee[];
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
  onRemove: () => void;
};

// One project: its name, + to start a new session, x to remove it from the
// sidebar (the folder stays on disk), and its sessions below, newest first.
function ProjectRow({ project, bees, selection, onSelect, onRemove }: ProjectRowProps) {
  const isNewHere = selection?.kind === "new" && selection.cwd === project.path;

  return (
    <div>
      <div className={cn("group flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted", isNewHere && "bg-muted")}>
        <span className="min-w-0 flex-1 truncate font-medium" title={project.path}>
          {project.name}
        </span>
        <button
          className="text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground"
          title="Remove from sidebar"
          onClick={onRemove}
        >
          <X className="size-4" />
        </button>
        <button
          className="text-muted-foreground hover:text-foreground"
          title={`New session in ${project.name}`}
          onClick={() => onSelect({ kind: "new", cwd: project.path })}
        >
          <Plus className="size-4" />
        </button>
      </div>
      {[...bees].reverse().map((bee) => {
        const active = selection?.kind === "bee" && selection.beeId === bee.id;
        return (
          <button
            key={bee.id}
            className={cn(
              "flex w-full items-center gap-2 rounded-md py-1 pr-2 pl-5 text-left text-muted-foreground hover:bg-muted",
              active && "bg-muted text-foreground",
            )}
            onClick={() => onSelect({ kind: "bee", beeId: bee.id })}
          >
            <StatusDot bee={bee} />
            <span className="min-w-0 flex-1 truncate">{bee.title}</span>
            {bee.startedBy === "queen" && <Crown className="size-3 shrink-0 text-amber-400/70" aria-label="Started by the Queen" />}
          </button>
        );
      })}
    </div>
  );
}

// A bee's state as a dot. Blue: waiting for a permission answer.
// Pulsing amber: working. Grey: waiting for a message.
function StatusDot({ bee }: { bee: Bee }) {
  return (
    <span
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        bee.permissionRequests.length > 0
          ? "bg-sky-500"
          : bee.busy
            ? "animate-pulse bg-amber-400"
            : "bg-muted-foreground/50",
      )}
    />
  );
}

// Plan use for the whole account: how much of the 5-hour and 7-day windows is used.
function LimitsFooter({ limits }: { limits: PlanLimits[] }) {
  if (limits.length === 0) return null;
  return (
    <div className="space-y-1 border-t px-5 py-3 text-xs text-muted-foreground tabular-nums">
      {limits.map((l) => (
        <div key={l.provider} className="flex justify-between">
          <span>{l.provider === "claude" ? "Claude plan" : "Codex plan"}</span>
          <span>
            5h <span className="text-foreground">{Math.round(l.fiveHour * 100)}%</span> · 7d{" "}
            <span className="text-foreground">{Math.round(l.sevenDay * 100)}%</span>
          </span>
        </div>
      ))}
    </div>
  );
}
