// "codex" gets added here later. A string union stays readable in JSON and SQLite.
export type ProviderId = "claude";

export type Usage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export const emptyUsage: Usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
};

// A folder in the projects folder.
export type Project = { name: string; path: string };

export type ModelInfo = { id: string; name: string; description?: string };

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  models: ModelInfo[];
};

export type Block =
  | { kind: "user"; text: string }
  | { kind: "text"; text: string }
  | {
      kind: "tool";
      id: string;
      name: string;
      input: unknown;
      output?: string;
      isError?: boolean;
    }
  | { kind: "note"; text: string }; // "Switched to opus", later "Handoff from codex"

// A bee is a record Hive owns. The live session behind it can end and be resumed.
export type Bee = {
  id: string;
  title: string;
  cwd: string;
  provider: ProviderId;
  model: string;
  providerSessionId?: string; // the CLI's own session id, used for --resume
  blocks: Block[];
  busy: boolean; // a turn is running
  usage: Usage; // whole session
  costUsd: number; // whole session
};

// How much of the subscription's usage windows is used, from 0 to 1.
// It belongs to the account, not to one bee, so Hive keeps one per provider.
export type PlanLimits = { provider: ProviderId; fiveHour: number; sevenDay: number };
