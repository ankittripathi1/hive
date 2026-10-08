import type { BeeEvent } from "../../bun/engines/types";

// Shows one bee event. Events the user doesn't need to see render nothing.
export function EventRow({ event: e }: { event: BeeEvent }) {
  switch (e.type) {
    case "started":
      return <div className="text-xs text-muted-foreground">started on {e.model}</div>;
    case "text":
      return <div className="whitespace-pre-wrap">{e.text}</div>;
    case "tool_call":
      return (
        <div className="font-mono text-xs text-amber-400">
          &gt; {e.name} {JSON.stringify(e.input).slice(0, 100)}
        </div>
      );
    case "tool_result":
      return (
        <div className={`font-mono text-xs ${e.isError ? "text-destructive" : "text-muted-foreground"}`}>
          {e.output.slice(0, 200)}
        </div>
      );
    case "exited":
      return <div className="text-xs text-muted-foreground">bee stopped</div>;
    default:
      return null;
  }
}
