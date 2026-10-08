import { cn } from "@/lib/utils";
import type { Bee } from "../../shared/bee";

// A bee's state as a small dot. Blue: waiting for a permission answer.
// Pulsing honey: working. Grey: waiting for a message.
export function StatusDot({ bee, className }: { bee: Bee; className?: string }) {
  return (
    <span
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        bee.permissionRequests.length > 0
          ? "bg-sky-400"
          : bee.busy
            ? "animate-pulse bg-primary"
            : "bg-muted-foreground/40",
        className,
      )}
    />
  );
}
