// Based on assistant-ui's standalone Agent plan pattern, using provider-reported statuses.
import { Check, Circle, LoaderCircle } from "lucide-react";
import type { AgentPlan as Plan } from "../../../shared/agentPlan";
import { cn } from "@/shared/utils";

const statusLabel = { completed: "Completed", in_progress: "In progress", pending: "Not started" };

export function AgentPlan({ steps, explanation }: Plan) {
  const completed = steps.filter((step) => step.status === "completed").length;
  const percent = steps.length ? Math.round(completed / steps.length * 100) : 0;
  return (
    <section data-slot="agent-plan" aria-label="Agent plan" className="min-w-0 space-y-3 rounded-lg border bg-muted/20 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Agent plan</h3>
        <span className="text-muted-foreground tabular-nums">{completed} of {steps.length} completed</span>
      </div>
      {explanation && <p className="whitespace-pre-wrap break-words text-muted-foreground">{explanation}</p>}
      <div role="progressbar" aria-label="Plan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${completed} of ${steps.length} completed`} className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      {steps.length ? <ol className="space-y-2">
        {steps.map((step, i) => {
          const Icon = step.status === "completed" ? Check : step.status === "in_progress" ? LoaderCircle : Circle;
          return <li key={i} aria-current={step.status === "in_progress" ? "step" : undefined} className="flex items-start gap-2">
            <Icon aria-hidden="true" className={cn("mt-0.5 size-3.5 shrink-0", step.status === "in_progress" && "text-primary motion-safe:animate-spin", step.status !== "in_progress" && "text-muted-foreground")} />
            <span className={cn("min-w-0 flex-1 break-words", step.status === "completed" && "text-muted-foreground", step.status === "in_progress" && "font-medium")}>{step.label}</span>
            <span className={cn("shrink-0 text-muted-foreground", step.status !== "in_progress" && "sr-only")}>{statusLabel[step.status]}</span>
          </li>;
        })}
      </ol> : <p className="text-muted-foreground">No steps in this plan.</p>}
    </section>
  );
}
