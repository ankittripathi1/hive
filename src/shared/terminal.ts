export type TerminalEvent = { id: string } & (
  | { kind: "data"; data: string }
  | { kind: "exit"; code: number }
);

export type TerminalSize = { cols: number; rows: number };
