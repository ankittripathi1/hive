import { GitBranch, GitMerge } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Bee, ProviderId, ProviderInfo } from "../../shared/bee";

type Props = {
  bee?: Bee;
  cwd: string;
  providers: ProviderInfo[];
  provider: ProviderId;
  model: string;
  onProviderChange: (provider: ProviderId) => void;
  onModelChange: (model: string) => void;
  onStop: () => void;
  // Only for a new session in a git project: start on a new branch in its own worktree.
  canWorktree: boolean;
  worktree: boolean;
  onWorktreeChange: (worktree: boolean) => void;
  onMerge: () => void;
};

// Top bar: project, provider, model, status and stop.
// The model can change between turns and the conversation carries over.
// The provider is fixed once the bee exists, until provider handoff is built.
// A new session in a git project can start in its own worktree. A bee with a
// worktree shows its branch and a Merge button once it stops working.
export function BeeHeader({
  bee,
  cwd,
  providers,
  provider,
  model,
  onProviderChange,
  onModelChange,
  onStop,
  canWorktree,
  worktree,
  onWorktreeChange,
  onMerge,
}: Props) {
  const current = bee?.provider ?? provider;
  const models = providers.find((p) => p.id === current)?.models ?? [];
  const needsYou = (bee?.permissionRequests.length ?? 0) > 0;
  const status = !bee ? "new" : needsYou ? "needs you" : bee.busy ? "working" : "waiting";
  const subtitle = bee?.role === "queen" ? "Your main agent, in ~/.hive" : cwd.split("/").pop();

  return (
    <header className="flex items-center gap-2 border-b p-3">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{bee?.title ?? "New session"}</div>
        <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
      </div>
      {!bee && canWorktree && (
        <Select value={worktree ? "worktree" : "local"} onValueChange={(v) => onWorktreeChange(v === "worktree")}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="local">Main folder</SelectItem>
            <SelectItem value="worktree">New worktree</SelectItem>
          </SelectContent>
        </Select>
      )}
      {bee?.worktree && (
        <Badge variant="outline" className="max-w-48 gap-1" title={bee.worktree.path}>
          <GitBranch className="size-3" />
          <span className="truncate">{bee.worktree.branch}</span>
        </Badge>
      )}
      {bee?.worktree && !bee.busy && (
        <Button size="sm" variant="secondary" onClick={onMerge}>
          <GitMerge className="size-4" />
          Merge
        </Button>
      )}
      <Select value={current} onValueChange={(v) => onProviderChange(v as ProviderId)} disabled={!!bee}>
        <SelectTrigger className="w-36">
          <SelectValue placeholder="Provider" />
        </SelectTrigger>
        <SelectContent>
          {providers.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={bee?.model ?? model} onValueChange={onModelChange} disabled={bee?.busy}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder={models.length ? "Model" : "Loading models..."} />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Badge
        variant={bee?.busy ? "default" : "secondary"}
        className={needsYou ? "bg-sky-500 text-white" : undefined}
      >
        {status}
      </Badge>
      {bee?.busy && (
        <Button variant="destructive" size="sm" onClick={onStop}>
          Stop
        </Button>
      )}
    </header>
  );
}
