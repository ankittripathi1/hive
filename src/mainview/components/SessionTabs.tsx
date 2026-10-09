import { Tabs } from "radix-ui";
import { Plus, X } from "lucide-react";
import type { Bee } from "../../shared/bee";
import type { Selection } from "../view";
import { StatusDot } from "./StatusDot";
export function sessionKey(selection: Selection) {
  return selection.kind === "bee" ? selection.beeId : `new:${selection.cwd}`;
}
export function SessionTabs({
  selections,
  workers,
  onClose,
  onNew,
}: {
  selections: Selection[];
  workers: Bee[];
  onClose: (s: Selection) => void;
  onNew: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center bg-sidebar/40 px-2 py-0.5">
      <div className="min-w-0 flex-1">
        <Tabs.List
          aria-label="Project sessions"
          title="Switch tabs: Ctrl+Tab / Ctrl+Shift+Tab · ⌘ or Ctrl+1–9"
          className="flex overflow-x-auto py-1"
        >
          {selections.map((s) => {
            const bee = s.kind === "bee" ? workers.find((b) => b.id === s.beeId) : undefined;
            return (
              <div
                key={sessionKey(s)}
                className="flex shrink-0 items-center rounded-md pr-1 has-[[data-state=active]]:bg-card has-[[data-state=active]]:shadow-sm"
              >
                <Tabs.Trigger
                  value={sessionKey(s)}
                  title={bee?.title || "New session"}
                  className="flex max-w-52 items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:text-foreground"
                >
                  <span className="truncate">{bee?.title || "New session"}</span>
                  {bee && <StatusDot bee={bee} />}
                  {!!bee?.permissionRequests.length && (
                    <span className="shrink-0 text-ask">Needs you</span>
                  )}
                </Tabs.Trigger>
                <button
                  aria-label={`Close ${bee?.title || "new session"} tab`}
                  disabled={s.kind === "new" && selections.length === 1}
                  title={s.kind === "new" ? "Close draft tab" : "Close tab (worker keeps running)"}
                  onClick={() => onClose(s)}
                  className="grid size-6 place-items-center rounded text-muted-foreground disabled:opacity-30 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3" />
                </button>
              </div>
            );
          })}
        </Tabs.List>
      </div>
      <button
        aria-label="New session tab"
        title="New session"
        onClick={onNew}
        className="ml-1 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
