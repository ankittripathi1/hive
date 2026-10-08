export type Usage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export type BeeEvent =
  | { type: "started", sessionId: string; model: string }
  | { type: "text", text: string }
  | { type: "tool_call", id: string; name: string; input: unknown }
  | { type: "tool_result", id: string; output: string; isError: boolean }
  | { type: "turn_done", usage: Usage; costUsd: number | null }
  | { type: "limits"; fiveHour: number; sevenDay: number }
  | { type: "exited"; code: number };

export interface Bee {
  send(text: string): void;
  stop(): void;
}
