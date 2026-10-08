import type { Block } from "../../shared/bee";
import { Markdown } from "./Markdown";
import { ToolCard } from "./ToolCard";

// Draws one transcript block.
export function BlockRow({ block: b }: { block: Block }) {
  switch (b.kind) {
    case "user":
      return (
        <div className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-lg bg-muted px-3 py-2">{b.text}</div>
      );
    case "text":
      return <Markdown>{b.text}</Markdown>;
    case "tool":
      return <ToolCard block={b} />;
    case "note":
      return <div className="text-center text-xs text-muted-foreground">{b.text}</div>;
    case "report":
      // Hive itself writing to the agent: a report to the Queen, or a request
      // to a bee (like "commit your changes"). Not typed by the user.
      return (
        <div className="border-l-2 border-amber-400/60 pl-3 text-xs text-muted-foreground">
          <div className="mb-1 font-medium text-amber-400/80">From Hive</div>
          <Markdown>{b.text}</Markdown>
        </div>
      );
  }
}
