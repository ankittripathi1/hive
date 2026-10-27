import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import type { Project } from "@shared/bee";
import { timeAgo } from "@/shared/format";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import { rpc } from "@/rpc";
import type { AttentionItem } from "./attention";

type Props = {
  items: AttentionItem[];
  projects: Project[];
  onOpen: (item: AttentionItem) => void;
};

const HEADINGS = { "needs-you": "Needs your answer", failed: "Failed", done: "Finished" } as const;

// The attention inbox list: sessions waiting for an answer, failed turns, and
// finished turns not yet viewed. Blockers come first and stand out; finished
// work is quieter. Viewing a session clears its finished or failed turn.
export function AttentionInbox({ items, projects, onOpen }: Props) {
  const finished = items.filter((item) => item.kind === "done");
  const where = (item: AttentionItem) =>
    item.bee.role === "queen" ? "Queen Bee" : projects.find((p) => p.path === item.bee.cwd)?.name ?? item.bee.cwd;

  if (items.length === 0)
    return <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing needs you right now.</p>;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {(["needs-you", "failed", "done"] as const).map((kind) => {
          const rows = items.filter((item) => item.kind === kind);
          if (rows.length === 0) return null;
          return (
            <section key={kind} aria-label={HEADINGS[kind]}>
              <h3 className="px-2.5 pt-2 pb-1 text-[0.6875rem] font-medium text-muted-foreground">{HEADINGS[kind]}</h3>
              {rows.map((item) => (
                <button
                  key={item.bee.id}
                  type="button"
                  onClick={() => onOpen(item)}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left outline-none hover:bg-accent/60 focus-visible:bg-accent/60",
                    kind === "done" && "text-muted-foreground",
                  )}
                >
                  {kind === "needs-you" ? <CircleHelp className="mt-0.5 size-4 shrink-0 text-ask" />
                    : kind === "failed" ? <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
                    : <CircleCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground/70" />}
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", kind !== "done" && "font-medium text-foreground")}>
                      {item.bee.role === "queen" ? "Queen Bee" : item.bee.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {kind === "needs-you" ? item.bee.permissionRequests[0]?.title : where(item)}
                    </span>
                    {kind === "needs-you" && <span className="block truncate text-xs text-muted-foreground">{where(item)}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(item.at)}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
      {finished.length > 0 && (
        <div className="flex shrink-0 justify-end border-t border-border px-2 py-1.5">
          <Button variant="quiet" size="xs" onClick={() => rpc.send.markSeen({ beeIds: finished.map((item) => item.bee.id) })}>
            Clear finished
          </Button>
        </div>
      )}
    </div>
  );
}

// The inbox button's badge. Blockers show as a count in their color. Only
// finished work shows as a small quiet dot.
export function AttentionBadge({ items }: { items: AttentionItem[] }) {
  const asks = items.filter((item) => item.kind === "needs-you").length;
  const blockers = asks + items.filter((item) => item.kind === "failed").length;
  if (blockers > 0)
    return (
      <span className={cn("grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.625rem] font-semibold leading-none text-white", asks ? "bg-ask" : "bg-destructive")}>
        {blockers}
      </span>
    );
  if (items.length > 0) return <span aria-hidden className="size-1.5 rounded-full bg-muted-foreground/60" />;
  return null;
}
