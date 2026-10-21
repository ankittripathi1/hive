import { useEffect, useState } from "react";
import type { Block, TurnActivity } from "../../../shared/bee";
import { RunActivity, type RunActivityEntry } from "@/shared/assistant-ui/run-activity";
import { Markdown } from "@/shared/Markdown";
import { ToolCard, ToolGroup, groupSummary, type ToolBlock } from "./ToolCard";
import { latestAgentPlan } from "../../../shared/agentPlan";
import { AgentPlan } from "@/shared/assistant-ui/agent-plan";

type Props = {
  work: Block[]; // the turn's tool calls and in-between text, in order
  live: boolean; // the turn is still running
  activity?: TurnActivity;
  model?: string;
};

// A collapsible activity group keeps commentary and tool runs in order.
// Saved timing belongs to the response, so reopening it never restarts the clock.
export function Thinking({ work, live, activity, model = "Model" }: Props) {
  const [open, setOpen] = useState(true);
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
  const statusLabel = `${model} ${live ? "working" : "worked"}${duration ? " for" : ""}`;
  const entries: RunActivityEntry[] = groupRuns(work).map((item, i) => ({
    id: Array.isArray(item) ? item[0].id : `commentary-${i}`,
    kind: Array.isArray(item) ? "tool" : "commentary",
    label: Array.isArray(item) ? groupSummary(item) : item.kind === "text" ? item.text.split("\n")[0] : "",
    content: Array.isArray(item) ? (
      item.length === 1 ? <ToolCard block={item[0]} compact /> : <ToolGroup blocks={item} compact />
    ) : (
      <div className="hive-activity-commentary px-2 py-0.5 text-[0.8125rem] text-muted-foreground">
        <Markdown>{item.kind === "text" ? item.text : ""}</Markdown>
      </div>
    ),
  }));

  const plan = latestAgentPlan(work);
  return <RunActivity status={live ? "running" : "complete"} statusLabel={statusLabel} durationLabel={duration || undefined} entries={entries} open={open} onOpenChange={setOpen} attention={plan && <AgentPlan {...plan} />} />;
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
