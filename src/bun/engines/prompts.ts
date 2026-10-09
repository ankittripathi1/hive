import type { RewindTarget } from "./types";

// Finds a user message in a provider's history by its text, for messages
// saved before Hive kept native ids. Counts from the end, since the newest
// history lines up with Hive's even when compaction cut the oldest.
// `textOf` returns undefined for entries that aren't the user's prompts.
// A message sent after a provider switch has the handoff brief in front.
export function findPrompt<T>(history: T[], textOf: (entry: T) => string | undefined, target: RewindTarget): number {
  if (!target.text.trim()) return -1;
  let later = target.later;
  for (let i = history.length - 1; i >= 0; i--) {
    const text = textOf(history[i]);
    if (text === undefined || (text !== target.text && !text.endsWith(`\n\n${target.text}`))) continue;
    if (later-- === 0) return i;
  }
  return -1;
}
