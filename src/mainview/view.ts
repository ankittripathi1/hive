// What the main area shows. The nav rail on the left picks one.
export type View =
  | { kind: "queen" }
  | { kind: "project"; path: string }
  | { kind: "notes" }
  | { kind: "docs" }
  | { kind: "settings" };

// Inside a project: an existing bee, or a new session draft that starts with
// the first message. Each draft has its own id, so a project can hold many.
export type Selection = { kind: "bee"; beeId: string } | { kind: "new"; cwd: string; id: string };

// A fresh draft tab for a project.
export function newDraft(cwd: string): Selection {
  return { kind: "new", cwd, id: crypto.randomUUID() };
}
