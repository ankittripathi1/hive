import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils";

// A docked secondary list: its header stays at the bottom when folded, and
// its own scroll area leaves space for the main list when expanded.
export function SidebarFooterSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section aria-label={title} className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-t bg-sidebar px-2 py-1">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex h-8 w-full shrink-0 items-center gap-1 rounded-md px-1 text-left text-[0.6875rem] font-semibold tracking-wide text-muted-foreground uppercase hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", open && "rotate-90")} />
        {title}
        <span className="ml-auto rounded-full bg-muted px-1.5 text-[0.625rem] leading-4 tabular-nums">{count}</span>
      </button>
      <div id={id} hidden={!open} className="min-h-0 overflow-y-auto">{children}</div>
    </section>
  );
}
