import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { AUTO_SETTLE_MAX_HOURS, AUTO_SETTLE_MIN_HOURS, DEFAULT_MODELS, DEFAULT_UI_SIZE, uiSizePixels, type Config, type SettingsChange } from "../shared/config";

export type { Config };

// Hive's home folder. It holds the settings, the database, and later the
// Queen's files, worktrees, notes and docs.
export const HIVE_DIR = join(homedir(), ".hive");
export const DB_PATH = join(HIVE_DIR, "hive.db");
const CONFIG_PATH = join(HIVE_DIR, "config.json");

const defaults: Config = {
  theme: "light",
  lightTheme: "porcelain",
  darkTheme: "beeswax-dark",
  windowOpacity: 100,
  windowBlur: true,
  windowBlurAmount: 100,
  uiFont: "manrope",
  uiSize: DEFAULT_UI_SIZE,
  chatFont: "ui",
  chatSize: 14,
  codeFont: "geist-mono",
  codeSize: 12,
  terminalFont: "geist-mono",
  terminalSize: 13,
  projectsDir: join(homedir(), "Developer"),
  notesDir: join(HIVE_DIR, "notes"),
  docsDir: join(HIVE_DIR, "docs"),
  projects: [],
  editor: "zed",
  defaultModel: DEFAULT_MODELS.claude,
  defaultAccess: "edits",
  autoCompactTokens: 200_000,
  autoLearnSkills: true,
  autoSettleHours: 72,
  notifications: true,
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
  config.uiSize = uiSizePixels(config.uiSize);
  if (!Number.isFinite(config.windowOpacity) || config.windowOpacity < 0 || config.windowOpacity > 100)
    config.windowOpacity = defaults.windowOpacity;
  if (!Number.isFinite(config.windowBlurAmount) || config.windowBlurAmount < 0 || config.windowBlurAmount > 100)
    config.windowBlurAmount = defaults.windowBlurAmount;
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
  if (change.uiSize !== undefined && uiSizePixels(change.uiSize) !== change.uiSize)
    throw new Error("UI font size must be between 12 px and 24 px.");
  for (const key of ["chatSize", "codeSize", "terminalSize"] as const) {
    const size = change[key];
    if (size !== undefined && (!Number.isFinite(size) || size < 12 || size > 24))
      throw new Error("Font size must be between 12 px and 24 px.");
  }
  if (change.windowOpacity !== undefined &&
      (!Number.isFinite(change.windowOpacity) || change.windowOpacity < 0 || change.windowOpacity > 100))
    throw new Error("Background opacity must be between 0% and 100%.");
  if (change.windowBlurAmount !== undefined &&
      (!Number.isFinite(change.windowBlurAmount) || change.windowBlurAmount < 0 || change.windowBlurAmount > 100))
    throw new Error("Blur amount must be between 0% and 100%.");
  const hours = change.autoSettleHours;
  if (hours != null && !(hours >= AUTO_SETTLE_MIN_HOURS && hours <= AUTO_SETTLE_MAX_HOURS))
    throw new Error("Settle idle sessions after 1 hour to 90 days.");
  Object.assign(config, change);
  mkdirSync(config.notesDir, { recursive: true });
  mkdirSync(config.docsDir, { recursive: true });
  await saveConfig(config);
  return config;
}
