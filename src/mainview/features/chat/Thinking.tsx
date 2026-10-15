import { useEffect, useId, useState } from "react";
import { ChevronRight, LoaderCircle } from "lucide-react";
import { cn } from "@/shared/utils";
import type { Block, TurnActivity } from "../../../shared/bee";
import { Markdown } from "@/shared/Markdown";
import { ToolCard, ToolGroup, type ToolBlock } from "./ToolCard";

type Props = {
  work: Block[]; // the turn's tool calls and in-between text, in order
  live: boolean; // the turn is still running
  activity?: TurnActivity;
  model?: string;
};

// A collapsible activity rail connects commentary and tool runs in order.
// Saved timing belongs to the response, so reopening it never restarts the clock.
export function Thinking({ work, live, activity, model = "Model" }: Props) {
  const [open, setOpen] = useState(true);
  const contentId = useId();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!live || !activity) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live, activity?.startedAt]);

  const end = activity?.finishedAt ?? (live ? now : undefined);
  const seconds = activity && end !== undefined ? Math.max(0, Math.floor((end - activity.startedAt) / 1000)) : undefined;
  const duration = seconds === undefined ? "" : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const label = `${model} ${live ? "working" : "worked"}${duration ? ` for ${duration}` : ""}`;

  return (
    <div className="text-xs">
      <button
        type="button"
        className="flex max-w-full items-center gap-2 rounded-md py-1 text-left text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
        <span>{label}</span>
        {live && <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-spin" />}
      </button>
      {open && (
        <ol id={contentId} aria-label="Agent activity" className="hive-activity-rail mt-1 ml-[7px] list-none border-l">
          {groupRuns(work).map((item, i) => (
            <li key={i} className="hive-activity-step relative min-w-0 pl-3">
              {Array.isArray(item) ? (
                item.length === 1 ? (
                  <ToolCard block={item[0]} compact />
                ) : (
                  <ToolGroup blocks={item} compact />
                )
              ) : (
                <div className="hive-activity-commentary px-2 py-0.5 text-[0.8125rem] text-muted-foreground">
                  <Markdown>{item.kind === "text" ? item.text : ""}</Markdown>
                </div>
              )}
            </li>
          ))}
        </ol>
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
