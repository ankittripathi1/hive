import type { Access, ProviderId } from "./bee";

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  claude: "opus",
  codex: "gpt-6.1-sol",
};
export const DEFAULT_EFFORT = "medium";

export type Theme = "system" | "light" | "dark";

// The settings in ~/.hive/config.json. The Settings page edits all of them
// except `projects`, which the sidebar manages.
export type Config = {
  theme: Theme;
  lightTheme: string; // palette id used in light mode, from shared/themes.ts
  darkTheme: string; // palette id used in dark mode
  projectsDir: string; // where the Queen looks for projects and creates new ones
  notesDir: string;
  docsDir: string;
  projects: string[]; // folders the user added to the sidebar, in the order added
  editor: string; // command that opens a folder or file in the user's editor, like "zed" or "code"
  defaultModel: string; // Claude model for new sessions and the Queen, like "opus"
  defaultAccess: Access; // what new sessions may do without asking
  // Sessions compact their context when it reaches this many tokens.
  // Claude accepts 100k to 1M. Applies to sessions started after a change.
  autoCompactTokens: number;
};

export const AUTO_COMPACT_MIN = 100_000;
export const AUTO_COMPACT_MAX = 1_000_000;

// The settings the Settings page can change.
export type SettingsChange = Partial<Omit<Config, "projects">>;
