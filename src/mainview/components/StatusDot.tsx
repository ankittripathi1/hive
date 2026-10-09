import { CircleHelp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bee } from "../../shared/bee";

// A bee's state as a small hexagon, like a cell in the hive. Blue: waiting
// for a permission answer. Pulsing honey: working. Grey: ready for a message.
export function StatusDot({ bee, className }: { bee: Bee; className?: string }) {
  if (bee.permissionRequests.length)
    return (
      <CircleHelp
        role="img"
        aria-label="Needs your approval"
        className={cn("size-3.5 shrink-0 text-ask", className)}
      />
    );
  return (
    <span
      role="img"
      aria-label={
        bee.compacting ? "Compacting context" : bee.busy ? "Working" : "Ready for a message"
      }
      title={bee.compacting ? "Compacting context" : bee.busy ? "Working" : "Ready for a message"}
      className={cn(
        "hex h-2.5 w-[9px] shrink-0",
        bee.permissionRequests.length > 0
          ? "bg-ask"
          : bee.busy
            ? "motion-safe:animate-pulse bg-primary"
            : "bg-muted-foreground/40",
        className,
      )}
    />
  );
}
