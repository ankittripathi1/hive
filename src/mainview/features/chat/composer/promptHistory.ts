// Steps through earlier prompts with ArrowUp and ArrowDown, like a shell.
// `at` is the index shown now, or null when not browsing. Down past the
// newest prompt empties the box. Returns null when the key should just
// move the caret.
export function stepHistory(
  history: string[],
  at: number | null,
  direction: "up" | "down",
): { at: number | null; text: string } | null {
  if (direction === "up") {
    const next = at === null ? history.length - 1 : at - 1;
    return next >= 0 ? { at: next, text: history[next] } : null;
  }
  if (at === null) return null;
  const next = at + 1;
  return next < history.length ? { at: next, text: history[next] } : { at: null, text: "" };
}
