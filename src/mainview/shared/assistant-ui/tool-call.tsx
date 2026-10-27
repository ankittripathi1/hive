// Adapted from assistant-ui Tool call (MIT), with Hive’s tool icons, errors and detail renderers.
import type { ReactNode } from "react";
import { Check, ChevronRight, LoaderCircle, CircleAlert, Wrench } from "lucide-react";
import { Collapsible } from "radix-ui";
import { cn } from "@/shared/utils";

type ToolCallProps = {
  label: string;
  activeLabel: string;
  query: string;
  running: boolean;
  failed?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon?: ReactNode;
  children: ReactNode;
};

export function ToolCall({ label, activeLabel, query, running, failed, open, onOpenChange, icon, children }: ToolCallProps) {
  return (
    <Collapsible.Root data-slot="tool-call" data-running={running || undefined} data-failed={failed || undefined} open={open} onOpenChange={onOpenChange} className="hive-tool-call w-full min-w-0 rounded-xl text-xs">
      <Collapsible.Trigger className="group/trigger flex min-h-10 w-full min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-background/60">{running ? <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" /> : icon ?? <Wrench aria-hidden="true" className="size-3.5" />}</span>
        <span className={cn("shrink-0", failed && "text-destructive")}>{running ? activeLabel : label}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[0.6875rem]" title={query}>{query}</span>
        {!running && (failed ? <CircleAlert aria-label="Failed" className="size-3.5 shrink-0 text-destructive" /> : <Check aria-label="Completed" className="size-3.5 shrink-0 text-chart-2" />)}
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 opacity-60 transition-transform group-data-[state=open]/trigger:rotate-90 motion-reduce:transition-none" />
      </Collapsible.Trigger>
      <Collapsible.Content className="hive-tool-content"><div className="px-3 pb-3 pt-1">{children}</div></Collapsible.Content>
    </Collapsible.Root>
  );
}
