import { expect, test } from "bun:test";
import { formatShortcut, matchesShortcut, shortcutFromEvent } from "./shortcut";

const key = (code: string, mods: Partial<Record<"ctrlKey" | "altKey" | "shiftKey" | "metaKey", boolean>> = {}) => ({
  code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods,
});

test("shortcutFromEvent orders modifiers and skips lone modifier keys", () => {
  expect(shortcutFromEvent(key("Space", { altKey: true }))).toBe("Alt+Space");
  expect(shortcutFromEvent(key("KeyD", { metaKey: true, ctrlKey: true }))).toBe("Ctrl+Meta+KeyD");
  expect(shortcutFromEvent(key("AltLeft", { altKey: true }))).toBeNull();
  expect(matchesShortcut(key("Space", { altKey: true, shiftKey: true }), "Alt+Space")).toBe(false);
});

test("formatShortcut uses Mac symbols", () => {
  expect(formatShortcut("Alt+Space")).toBe("⌥ Space");
  expect(formatShortcut("Ctrl+Shift+KeyD")).toBe("⌃ ⇧ D");
});

test("a modifiers-only shortcut matches when its last modifier goes down", () => {
  expect(matchesShortcut(key("MetaLeft", { ctrlKey: true, metaKey: true }), "Ctrl+Meta")).toBe(true);
  expect(matchesShortcut(key("ControlLeft", { ctrlKey: true }), "Ctrl+Meta")).toBe(false);
  expect(matchesShortcut(key("KeyQ", { ctrlKey: true, metaKey: true }), "Ctrl+Meta")).toBe(false);
  expect(formatShortcut("Ctrl+Meta")).toBe("⌃ ⌘");
});
