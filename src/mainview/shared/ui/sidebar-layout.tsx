import { useEffect, useRef, useState, type ReactNode } from "react";
import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";
import { cn } from "@/shared/utils";

type Props = {
  sidebar: ReactNode;
  children: ReactNode;
  storageKey: string;
  label: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  collapsed?: boolean;
};

// How long the collapse and expand slide takes, in ms. Matches duration-200 below.
const SLIDE_MS = 200;

// Persist pixel widths only after a user resize; collapsing never overwrites them.
// Collapsing and expanding slide the width. Dragging the separator does not animate.
export function SidebarLayout({ sidebar, children, storageKey, label, defaultWidth, minWidth, maxWidth, collapsed = false }: Props) {
  const [initialWidth] = useState(() => {
    const saved = Number(localStorage.getItem(storageKey));
    return Number.isFinite(saved) && saved >= minWidth && saved <= maxWidth ? saved : defaultWidth;
  });
  const expandedWidth = useRef(initialWidth);
  const panel = usePanelRef();
  // True only while a collapse or expand slides. The panels' flex-grow transitions then.
  // It turns on during the same render that changes `collapsed`, so the transition
  // is already there when the library applies the new size limits.
  const [sliding, setSliding] = useState(false);
  const [lastCollapsed, setLastCollapsed] = useState(collapsed);
  if (lastCollapsed !== collapsed) {
    setLastCollapsed(collapsed);
    setSliding(true);
  }
  useEffect(() => {
    panel.current?.resize(collapsed ? "3.5rem" : expandedWidth.current);
  }, [collapsed, panel]);
  useEffect(() => {
    if (!sliding) return;
    const done = setTimeout(() => setSliding(false), SLIDE_MS);
    return () => clearTimeout(done);
  }, [sliding, collapsed]);

  return (
    <Group
      orientation="horizontal"
      className={cn(
        "h-full min-h-0 min-w-0 flex-1",
        sliding && "[&>[data-panel]]:transition-[flex-grow] [&>[data-panel]]:duration-200 [&>[data-panel]]:ease-out motion-reduce:[&>[data-panel]]:transition-none",
      )}
      onLayoutChanged={(_, { isUserInteraction }) => {
        if (collapsed || !isUserInteraction) return;
        const width = panel.current?.getSize().inPixels;
        if (width && width >= minWidth && width <= maxWidth) {
          expandedWidth.current = width;
          localStorage.setItem(storageKey, String(width));
        }
      }}
    >
      <Panel
        panelRef={panel}
        defaultSize={collapsed ? "3.5rem" : initialWidth}
        minSize={collapsed ? "3.5rem" : minWidth}
        maxSize={collapsed ? "3.5rem" : maxWidth}
        groupResizeBehavior="preserve-pixel-size"
      >
        {sidebar}
      </Panel>
      <Separator
        disabled={collapsed}
        aria-label={`Resize ${label}`}
        title={collapsed ? undefined : `Drag to resize ${label}; double-click to reset`}
        data-axis="horizontal"
        className="hive-separator aria-disabled:pointer-events-none"
      />
      <Panel minSize={0} className="flex min-h-0 min-w-0">
        {children}
      </Panel>
    </Group>
  );
}
