// What the main area shows. The nav rail on the left picks one.
export type View =
  | { kind: "queen" }
  | { kind: "project"; path: string }
  | { kind: "notes" }
  | { kind: "docs" }
  | { kind: "settings" };

// Inside a project: an existing bee, or a new session that starts with the first message.
export type Selection = { kind: "bee"; beeId: string } | { kind: "new"; cwd: string };
