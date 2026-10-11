import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEFAULT_MODELS, type Config, type SettingsChange } from "../shared/config";

export type { Config };

// Hive's home folder. It holds the settings, the database, and later the
// Queen's files, worktrees, notes and docs.
export const HIVE_DIR = join(homedir(), ".hive");
export const DB_PATH = join(HIVE_DIR, "hive.db");
const CONFIG_PATH = join(HIVE_DIR, "config.json");

const defaults: Config = {
  theme: "light",
  lightTheme: "beeswax",
  darkTheme: "night-hive",
  uiFont: "system",
  uiSize: 100,
  projectsDir: join(homedir(), "Developer"),
  notesDir: join(HIVE_DIR, "notes"),
  docsDir: join(HIVE_DIR, "docs"),
  projects: [],
  editor: "zed",
  defaultModel: DEFAULT_MODELS.claude,
  defaultAccess: "edits",
  autoCompactTokens: 200_000,
  autoLearnSkills: true,
  skillStates: {},
  dictationKey: "Alt+Space",
  dictationMode: "hold",
  dictationLanguage: "en",
  dictationRemoveFillers: true,
  dictationAddSpace: true,
  dictationWords: [],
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

// Applies changes from the Settings page to the live config and saves it.
// The config object is changed in place, because the rest of Hive holds on
// to it and reads the new values from there. New folders are created.
export async function changeSettings(config: Config, change: SettingsChange): Promise<Config> {
  Object.assign(config, change);
  mkdirSync(config.notesDir, { recursive: true });
  mkdirSync(config.docsDir, { recursive: true });
  await saveConfig(config);
  return config;
}
