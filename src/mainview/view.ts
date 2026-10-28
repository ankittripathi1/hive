// What the main area shows. The nav rail on the left picks one. "home" shows
// the Queen alone, until a project opens.
export type View =
  | { kind: "home" }
  | { kind: "project"; path: string }
  | { kind: "notes" }
  | { kind: "docs" }
  | { kind: "usage" }
  | { kind: "settings" };

// Inside a project: an existing bee, a new session draft that starts with
// the first message, or the Queen, who works across every project. Each
// draft has its own id, so a project can hold many. `prompt` fills the
// draft's composer, like when starting work on a task.
export type Selection =
  | { kind: "bee"; beeId: string }
  | { kind: "new"; cwd: string; id: string; prompt?: string }
  | { kind: "queen" };

// A fresh draft tab for a project, with an optional first message.
export function newDraft(cwd: string, prompt?: string): Selection {
  return { kind: "new", cwd, id: crypto.randomUUID(), prompt };
}
