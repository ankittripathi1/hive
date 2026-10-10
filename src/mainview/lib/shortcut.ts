// Keyboard shortcuts saved as text, like "Alt+Space" or "Ctrl+Shift+KeyD".
// Modifiers come first in a fixed order, then the key's `code`. `code` names
// the physical key, so Option doesn't change it (Option+Space types a
// non-breaking space, but its code is still "Space"). A shortcut can also be
// two or more modifiers alone, like "Ctrl+Meta" (Control+Command).

const MODIFIERS = ["Ctrl", "Alt", "Shift", "Meta"] as const;
const MODIFIER_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/;

type KeyLike = Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

// The shortcut a key press makes, or null for a lone modifier key.
export function shortcutFromEvent(event: KeyLike): string | null {
  if (!event.code || MODIFIER_CODES.test(event.code)) return null;
  const held = [event.ctrlKey, event.altKey, event.shiftKey, event.metaKey];
  return [...MODIFIERS.filter((_, i) => held[i]), event.code].join("+");
}

// The modifiers held during a key event: "Ctrl+Meta", or "" for none.
export function heldModifiers(event: KeyLike): string {
  const held = [event.ctrlKey, event.altKey, event.shiftKey, event.metaKey];
  return MODIFIERS.filter((_, i) => held[i]).join("+");
}

export function isModifierKey(event: Pick<KeyboardEvent, "code">): boolean {
  return MODIFIER_CODES.test(event.code);
}

// True when the event completes the shortcut. For a modifiers-only shortcut,
// that's the press of its last modifier.
export function matchesShortcut(event: KeyLike, shortcut: string): boolean {
  return (isModifierKey(event) ? heldModifiers(event) : shortcutFromEvent(event)) === shortcut;
}

// The key part of a shortcut: "Alt+Space" -> "Space".
export function shortcutKey(shortcut: string): string {
  return shortcut.split("+").at(-1) ?? "";
}

const SYMBOLS: Record<string, string> = { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘" };

// How a shortcut reads on a Mac: "Alt+Space" -> "⌥ Space".
export function formatShortcut(shortcut: string): string {
  return shortcut
    .split("+")
    .map((part) => SYMBOLS[part] ?? part.replace(/^Key|^Digit/, ""))
    .join(" ");
}
