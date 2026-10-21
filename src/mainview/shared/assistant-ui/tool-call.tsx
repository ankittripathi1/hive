// Adapted from assistant-ui Tool call (MIT), with Hive’s tool icons, errors and detail renderers.
import type { ReactNode } from "react";
import { Check, ChevronRight, LoaderCircle, CircleAlert } from "lucide-react";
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
    <Collapsible.Root data-slot="tool-call" open={open} onOpenChange={onOpenChange} className="w-full min-w-0 text-xs">
      <Collapsible.Trigger className="group/trigger flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 opacity-60 transition-transform group-data-[state=open]/trigger:rotate-90 motion-reduce:transition-none" />
        {running ? <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-spin" /> : icon}
        <span className={cn("shrink-0", failed && "text-destructive")}>{running ? activeLabel : label}</span>
        <span className="min-w-0 truncate rounded bg-foreground/[0.04] px-1.5 py-0.5 font-mono text-[0.6875rem]" title={query}>{query}</span>
        {!running && (failed ? <CircleAlert aria-label="Failed" className="ml-auto size-3.5 shrink-0 text-destructive" /> : <Check aria-label="Completed" className="ml-auto size-3.5 shrink-0 text-muted-foreground" />)}
      </Collapsible.Trigger>
      <Collapsible.Content className="px-2 pt-1 pb-2">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}
