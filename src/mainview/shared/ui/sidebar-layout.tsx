import { useEffect, useRef, useState, type ReactNode } from "react";
import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";
import { cn } from "@/shared/utils";
import { usePanelTransition } from "./usePanelTransition";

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

// Persist pixel widths only after a user resize; collapsing never overwrites them.
// Collapsing and expanding slide the width. Dragging the separator does not animate.
export function SidebarLayout({ sidebar, children, storageKey, label, defaultWidth, minWidth, maxWidth, collapsed = false }: Props) {
  const [initialWidth] = useState(() => {
    const saved = Number(localStorage.getItem(storageKey));
    return Number.isFinite(saved) && saved >= minWidth && saved <= maxWidth ? saved : defaultWidth;
  });
  const expandedWidth = useRef(initialWidth);
  const panel = usePanelRef();
  const { sliding } = usePanelTransition(!collapsed);
  useEffect(() => {
    panel.current?.resize(collapsed ? "3.5rem" : expandedWidth.current);
  }, [collapsed, panel]);

  return (
    <Group
      orientation="horizontal"
      resizeTargetMinimumSize={{ coarse: 24, fine: 10 }}
      className={cn(
        "h-full min-h-0 min-w-0 flex-1",
        sliding && "hive-panel-sliding",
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
        disableDoubleClick
        aria-label={`Resize ${label}`}
        title={collapsed ? undefined : `Drag to resize ${label}; double-click to reset`}
        data-axis="horizontal"
        className="hive-sidebar-resize hive-separator aria-disabled:pointer-events-none"
        onDoubleClick={() => {
          if (collapsed) return;
          expandedWidth.current = defaultWidth;
          panel.current?.resize(defaultWidth);
          localStorage.setItem(storageKey, String(defaultWidth));
        }}
      />
      <Panel minSize={0} className="hive-workspace flex min-h-0 min-w-0">
        {children}
      </Panel>
    </Group>
  );
}
