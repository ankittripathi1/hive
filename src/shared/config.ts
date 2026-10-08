import type { Access } from "./bee";

// The settings in ~/.hive/config.json. The Settings page edits all of them
// except `projects`, which the sidebar manages.
export type Config = {
  projectsDir: string; // where the Queen looks for projects and creates new ones
  notesDir: string;
  docsDir: string;
  projects: string[]; // folders the user added to the sidebar, in the order added
  editor: string; // command that opens a folder or file in the user's editor, like "zed" or "code"
  defaultModel: string; // Claude model for new sessions and the Queen, like "sonnet"
  defaultAccess: Access; // what new sessions may do without asking
};

// The settings the Settings page can change.
export type SettingsChange = Partial<Omit<Config, "projects">>;
