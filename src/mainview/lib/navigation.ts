import type { Selection, View } from "../view";

export type Destination = { view: View; selection?: Selection };
export type Navigation = { entries: Destination[]; index: number };

// Visiting after Back discards the old forward branch; repeated visits stay put.
export function visit(history: Navigation, destination: Destination): Navigation {
  if (JSON.stringify(history.entries[history.index]) === JSON.stringify(destination)) return history;
  const entries = [...history.entries.slice(0, history.index + 1), destination];
  return { entries, index: entries.length - 1 };
}

// Removed projects and sessions are skipped without adding another history entry.
export function travel(history: Navigation, direction: -1 | 1, available: (destination: Destination) => boolean = () => true): Navigation {
  for (let index = history.index + direction; index >= 0 && index < history.entries.length; index += direction) {
    if (available(history.entries[index])) return { ...history, index };
  }
  return history;
}
