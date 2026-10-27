import type { SidebarTab } from "@/features/projects/ProjectSidebar";

// Which panels show around a project's chat. Widths are not part of it:
// layouts only open and close panels, so each panel keeps its last dragged size.
export type Layout = {
  navCollapsed: boolean;
  inspectorOpen: boolean;
  inspectorTab: SidebarTab;
  terminalOpen: boolean;
};

export type LayoutName = "focus" | "review";

// Below this window width, the sidebar and the inspector don't both fit beside
// the chat, so only one of them stays open.
export const NARROW_WINDOW = 1100;

// Focus shows only the chat. Review shows the chat with the Changes panel.
export const LAYOUTS: Record<LayoutName, { label: string; key: string; panels: Partial<Layout> }> = {
  focus: { label: "Focus", key: "f", panels: { navCollapsed: true, inspectorOpen: false, terminalOpen: false } },
  review: { label: "Review", key: "r", panels: { navCollapsed: true, inspectorOpen: true, inspectorTab: "changes", terminalOpen: false } },
};

// The named layout the panels match right now, if any.
export function activeLayout(current: Layout): LayoutName | null {
  for (const name of Object.keys(LAYOUTS) as LayoutName[]) {
    const panels = LAYOUTS[name].panels;
    if ((Object.keys(panels) as (keyof Layout)[]).every((key) => panels[key] === current[key])) return name;
  }
  return null;
}

// Picks a named layout. `before` is the layout from before any named one was
// picked. Picking the layout that is already showing returns to `before`.
// Moving from one named layout to another keeps the first `before`.
export function switchLayout(current: Layout, before: Layout | null, name: LayoutName): { layout: Layout; before: Layout | null } {
  const active = activeLayout(current);
  if (active === name) return { layout: before ?? current, before: null };
  const saved = active && before ? before : current;
  return { layout: { ...current, ...LAYOUTS[name].panels }, before: saved };
}
