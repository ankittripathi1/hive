import type { ReactElement } from "react";
import { Tooltip } from "radix-ui";

// Portals keep icon labels visible outside the rail's scrolling region.
// Inverted colors, like ChaiUI's tooltip.
// Pass `delay` (ms) for tooltips on big rows. Each one then waits the full
// delay, so moving the mouse down a list doesn't pop up every label.
export function SidebarTooltip({ label, children, enabled = true, delay }: { label: string; children: ReactElement; enabled?: boolean; delay?: number }) {
  if (!enabled) return children;
  const tooltip = (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={10} collisionPadding={8} className="z-50 max-w-64 rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background [overflow-wrap:anywhere] motion-safe:animate-chai-fade">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
  if (delay === undefined) return tooltip;
  return (
    <Tooltip.Provider delayDuration={delay} skipDelayDuration={0}>
      {tooltip}
    </Tooltip.Provider>
  );
}
