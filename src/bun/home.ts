import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Hive's home folder. It holds the settings, the database, and later the
// Queen's files, worktrees, notes and docs.
export const HIVE_DIR = join(homedir(), ".hive");
export const DB_PATH = join(HIVE_DIR, "hive.db");
const CONFIG_PATH = join(HIVE_DIR, "config.json");

// The settings in ~/.hive/config.json.
export type Config = {
  projectsDir: string; // where the Queen looks for projects and creates new ones
  notesDir: string;
  docsDir: string;
  projects: string[]; // folders the user added to the sidebar, in the order added
  editor: string; // command that opens a folder or file in the user's editor, like "zed" or "code"
};

const defaults: Config = {
  projectsDir: join(homedir(), "Developer"),
  notesDir: join(HIVE_DIR, "notes"),
  docsDir: join(HIVE_DIR, "docs"),
  projects: [],
  editor: "zed",
};

// Reads the settings and makes sure Hive's folders exist. Keys missing from
// the file fall back to the defaults, so an older config file keeps working.
export async function loadConfig(): Promise<Config> {
  mkdirSync(HIVE_DIR, { recursive: true });
  const file = Bun.file(CONFIG_PATH);
  const saved: Partial<Config> = (await file.exists()) ? await file.json() : {};
  const config = { ...defaults, ...saved };
  mkdirSync(config.notesDir, { recursive: true });
  mkdirSync(config.docsDir, { recursive: true });
  await saveConfig(config); // writes the defaults on first start, so the file is easy to find and edit
  return config;
}

export async function saveConfig(config: Config) {
  await Bun.write(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n");
}
