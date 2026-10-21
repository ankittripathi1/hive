import { useLayoutEffect, useRef, useState } from "react";
import { Tabs } from "radix-ui";
import { Crown, Plus, X } from "lucide-react";
import type { Bee } from "../../../shared/bee";
import type { Selection } from "@/view";
import { StatusDot } from "@/shared/StatusDot";
import { ProviderIcon } from "@/shared/ProviderIcon";
// A tab's id, unique within a project's tab bar.
export function sessionKey(selection: Selection) {
  if (selection.kind === "queen") return "queen";
  return selection.kind === "bee" ? selection.beeId : `new:${selection.id}`;
}

// A project's tab bar. Tabs show in the order they opened. Drag a tab onto
// another to move it there; onMove gets both tabs' sessionKeys.
export function SessionTabs({
  selections,
  activeKey,
  workers,
  queen,
  onMove,
  onClose,
  onNew,
}: {
  selections: Selection[];
  activeKey: string;
  workers: Bee[];
  queen?: Bee;
  onMove: (from: string, to: string) => void;
  onClose: (s: Selection) => void;
  onNew: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Reveal only the tab strip; scrollIntoView can move the surrounding chat.
  useLayoutEffect(() => {
    const strip = list.current;
    const selected = strip?.querySelector<HTMLElement>('[data-state="active"]')?.parentElement;
    if (!strip || !selected) return;
    const bounds = strip.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < bounds.left) strip.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) strip.scrollLeft += tab.right - bounds.right;
  }, [activeKey, selections.length]);
  const [dragging, setDragging] = useState<string | null>(null);
  return (
    <div className="flex h-11 min-w-0 flex-1 items-center px-2">
      <div className="min-w-0 flex-1">
        <Tabs.List
          ref={list}
          aria-label="Project sessions"
          title="Switch tabs: Ctrl+Tab / Ctrl+Shift+Tab · ⌘ or Ctrl+1–9"
          className="hive-session-tabs flex gap-0.5 overflow-x-auto py-1"
        >
          {selections.map((s) => {
            const bee = s.kind === "queen" ? queen : s.kind === "bee" ? workers.find((b) => b.id === s.beeId) : undefined;
            const title = s.kind === "queen" ? "Queen Bee" : bee?.title || "New session";
            return (
              <div
                key={sessionKey(s)}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  setDragging(sessionKey(s));
                }}
                onDragOver={(e) => {
                  if (dragging) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging && dragging !== sessionKey(s)) onMove(dragging, sessionKey(s));
                  setDragging(null);
                }}
                onDragEnd={() => setDragging(null)}
                className={`hive-session-tab flex shrink-0 items-center rounded-md pr-1 ${dragging === sessionKey(s) ? "opacity-40" : ""} hover:bg-muted/40 has-[[data-state=active]]:bg-sidebar-accent`}
              >
                <Tabs.Trigger
                  value={sessionKey(s)}
                  title={title}
                  className="flex h-7 max-w-40 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:text-foreground"
                >
                  {s.kind === "queen" && <Crown aria-hidden className="size-3.5 shrink-0 text-primary" />}
                  {s.kind !== "queen" && bee && <ProviderIcon provider={bee.provider} className="size-3.5" />}
                  <span className="truncate">{title}</span>
                  {bee && (bee.busy || bee.compacting || bee.permissionRequests.length > 0) && <StatusDot bee={bee} />}
                  {!!bee?.permissionRequests.length && (
                    <span className="shrink-0 text-ask">Needs you</span>
                  )}
                </Tabs.Trigger>
                <button
                  aria-label={`Close ${title} tab`}
                  disabled={s.kind === "new" && selections.length === 1}
                  title={s.kind === "new" ? "Close draft tab" : s.kind === "queen" ? "Close tab (Queen Bee keeps running)" : "Close tab (worker keeps running)"}
                  onClick={() => onClose(s)}
                  className="hive-session-tab-close grid size-6 place-items-center rounded text-muted-foreground disabled:opacity-30 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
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
        className="ml-1 rounded-md p-1.5 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
