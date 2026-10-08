import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Bee, ProviderId, ProviderInfo } from "../../shared/bee";

type Props = {
  bee?: Bee;
  providers: ProviderInfo[];
  cwd: string;
  provider: ProviderId;
  model: string;
  onCwdChange: (cwd: string) => void;
  onProviderChange: (provider: ProviderId) => void;
  onModelChange: (model: string) => void;
  onStop: () => void;
};

// Top bar: folder, provider, model, status and stop.
// The model can change between turns. Switching mid-turn would kill the turn,
// since a switch starts a new process. The provider is fixed until handoff exists.
export function BeeHeader({
  bee,
  providers,
  cwd,
  provider,
  model,
  onCwdChange,
  onProviderChange,
  onModelChange,
  onStop,
}: Props) {
  const current = bee?.provider ?? provider;
  const models = providers.find((p) => p.id === current)?.models ?? [];
  const status = !bee ? "new" : bee.busy ? "working" : "waiting";

  return (
    <header className="flex items-center gap-2 border-b p-3">
      <Input
        className="flex-1 font-mono"
        value={bee?.cwd ?? cwd}
        onChange={(e) => onCwdChange(e.target.value)}
        disabled={!!bee}
      />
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
          <SelectValue placeholder="Model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Badge variant={bee?.busy ? "default" : "secondary"}>{status}</Badge>
      {bee?.busy && (
        <Button variant="destructive" size="sm" onClick={onStop}>
          Stop
        </Button>
      )}
    </header>
  );
}
