import type { Block } from "../../shared/bee";

// Draws one transcript block.
export function BlockRow({ block: b }: { block: Block }) {
  switch (b.kind) {
    case "user":
      return (
        <div className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-lg bg-muted px-3 py-2">{b.text}</div>
      );
    case "text":
      return <div className="whitespace-pre-wrap">{b.text}</div>;
    case "tool":
      return (
        <div className="font-mono text-xs">
          <div className="text-amber-400">
            &gt; {b.name} {JSON.stringify(b.input).slice(0, 100)}
          </div>
          {b.output !== undefined && (
            <div className={b.isError ? "text-destructive" : "text-muted-foreground"}>{b.output.slice(0, 200)}</div>
          )}
        </div>
      );
    case "note":
      return <div className="text-center text-xs text-muted-foreground">{b.text}</div>;
    case "report":
      // Hive telling the Queen about a bee. Not typed by the user.
      return (
        <div className="border-l-2 border-amber-400/60 pl-3 text-xs text-muted-foreground">
          <div className="mb-1 font-medium text-amber-400/80">Hive report</div>
          <div className="whitespace-pre-wrap">{b.text}</div>
        </div>
      );
  }
}
