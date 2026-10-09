import { useEffect, useId, useState } from "react";
import { ChevronRight, LoaderCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Block } from "../../shared/bee";
import { Markdown } from "./Markdown";
import { groupSummary, ToolCard, ToolGroup, type ToolBlock } from "./ToolCard";

type Props = {
  work: Block[]; // the turn's tool calls and in-between text, in order
  live: boolean; // the turn is still running
};

// The work an agent did before its answer, like Claude's desktop app shows
// it. While the turn runs, it's open and shows each step as it comes. When
// the turn is done it folds into one line, like "Read 3 files, ran 2 commands".
export function Thinking({ work, live }: Props) {
  const [open, setOpen] = useState(live);
  const contentId = useId();

  // Show new work as it starts, then fold up when the turn finishes.
  useEffect(() => {
    setOpen(live);
  }, [live]);

  const tools = work.filter((b): b is ToolBlock => b.kind === "tool");
  const label = live ? "Thinking..." : tools.length ? groupSummary(tools) : "Thought";

  return (
    <div className="text-xs">
      <button
        className="flex items-center gap-1.5 rounded-md py-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
      >
        {live ? (
          <LoaderCircle className="size-3.5 motion-safe:animate-spin" />
        ) : (
          <Sparkles className="size-3.5" />
        )}
        <span>{label}</span>
        <ChevronRight
          className={cn(
            "size-3.5 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && (
        <div id={contentId} className="mt-2 space-y-3">
          {groupRuns(work).map((item, i) =>
            Array.isArray(item) ? (
              item.length === 1 ? (
                <ToolCard key={i} block={item[0]} />
              ) : (
                <ToolGroup key={i} blocks={item} />
              )
            ) : (
              <div key={i} className="text-[0.8125rem] text-muted-foreground">
                <Markdown>{item.kind === "text" ? item.text : ""}</Markdown>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}

// Splits the work into text blocks and runs of tool calls in a row.
function groupRuns(work: Block[]): (Block | ToolBlock[])[] {
  const out: (Block | ToolBlock[])[] = [];
  for (const b of work) {
    const last = out.at(-1);
    if (b.kind === "tool" && Array.isArray(last)) last.push(b);
    else out.push(b.kind === "tool" ? [b] : b);
  }
  return out;
}
