import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MODELS = ["haiku", "sonnet", "opus"];

type Props = {
  cwd: string;
  model: string;
  running: boolean;
  onCwdChange: (cwd: string) => void;
  onModelChange: (model: string) => void;
  onStop: () => void;
}
export function BeeHeader({
  cwd,
  model,
  running,
  onCwdChange,
  onModelChange,
  onStop,
}: Props) {
  return (
    <header className="flex items-center gap-2 border-b p-3">
      <Input
        className="flex-1 font-mono"
        value={cwd}
        onChange={(e) => onCwdChange(e.target.value)}
        disabled={running}
      />
      <Select value={model} onValueChange={onModelChange} disabled={running}>
        <SelectTrigger className="w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODELS.map((m: string) => (
            <SelectItem key={m} value={m}>{m}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Badge variant={running ? "default" : "secondary"}>{running ? "running" : "idle"}</Badge>
      {running && (
        <Button variant="destructive" size="sm" onClick={onStop}>
          Stop
        </Button>
      )}
    </header>
  )
}
