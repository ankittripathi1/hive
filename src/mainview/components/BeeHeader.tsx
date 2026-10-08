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
};

// Top bar: project, provider, model, status and stop.
// The model can change between turns and the conversation carries over.
// The provider is fixed once the bee exists, until provider handoff is built.
export function BeeHeader({ bee, cwd, providers, provider, model, onProviderChange, onModelChange, onStop }: Props) {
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
