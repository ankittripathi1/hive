import type { ModelInfo, ProviderId, Usage } from "../../shared/bee";

// What a running CLI tells Hive. BeeManager turns these into Bee updates.
export type EngineEvent =
  | { type: "started"; sessionId: string; model: string }
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; output: string; isError: boolean }
  | { type: "turn_done"; usage: Usage; costUsd: number } // this turn only
  | { type: "limits"; fiveHour: number; sevenDay: number }
  | { type: "exited"; code: number };

export type StartOptions = {
  cwd: string;
  model: string;
  resumeId?: string;
  onEvent: (e: EngineEvent) => void;
};

// One live CLI process for a bee. To change the model, BeeManager starts a new one.
export interface Runtime {
  readonly model: string;
  send(text: string): void;
  interrupt(): void; // stop the turn, keep the session
  close(): void; // kill the process
}

// One provider, like Claude Code or Codex.
export interface Engine {
  id: ProviderId;
  name: string;
  listModels(): Promise<ModelInfo[]>;
  start(opts: StartOptions): Runtime;
}
