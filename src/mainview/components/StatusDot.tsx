import { cn } from "@/lib/utils";
import type { Bee } from "../../shared/bee";

// A bee's state as a small hexagon, like a cell in the hive. Blue: waiting
// for a permission answer. Pulsing honey: working. Grey: waiting for a message.
export function StatusDot({ bee, className }: { bee: Bee; className?: string }) {
  return (
    <span
      className={cn(
        "hex h-2.5 w-[9px] shrink-0",
        bee.permissionRequests.length > 0
          ? "bg-ask"
          : bee.busy
            ? "animate-pulse bg-primary"
            : "bg-muted-foreground/40",
        className,
      )}
    />
  );
}
