import { describe, expect, test } from "bun:test";
import { activeLayout, switchLayout, type Layout } from "./layout";

const working: Layout = { navCollapsed: false, inspectorOpen: true, inspectorTab: "tasks", terminalOpen: true };

describe("switchLayout", () => {
  test("Focus shows only the chat, and picking it again returns", () => {
    const focus = switchLayout(working, null, "focus");
    expect(focus.layout).toEqual({ ...working, navCollapsed: true, inspectorOpen: false, terminalOpen: false });
    expect(activeLayout(focus.layout)).toBe("focus");
    expect(switchLayout(focus.layout, focus.before, "focus")).toEqual({ layout: working, before: null });
  });

  test("going from Focus to Review still returns to the first layout", () => {
    const focus = switchLayout(working, null, "focus");
    const review = switchLayout(focus.layout, focus.before, "review");
    expect(review.layout).toMatchObject({ inspectorOpen: true, inspectorTab: "changes" });
    expect(switchLayout(review.layout, review.before, "review").layout).toEqual(working);
  });

  test("a layout changed by hand is saved as the new return point", () => {
    const focus = switchLayout(working, null, "focus");
    const changed = { ...focus.layout, terminalOpen: true };
    expect(activeLayout(changed)).toBeNull();
    expect(switchLayout(changed, focus.before, "review").before).toEqual(changed);
  });
});
