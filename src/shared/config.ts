import type { Access, ProviderId } from "./bee";

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  claude: "opus",
  codex: "gpt-6.1-sol",
  ollama: "qwen3.5:4b",
  opencode: "opencode/big-pickle",
};
export const DEFAULT_EFFORT = "medium";

export type Theme = "system" | "light" | "dark";

// Fonts the app's text can use. All are built into macOS or bundled with Hive.
export type UiFont = "manrope" | "system" | "geist" | "inter" | "montserrat" | "fraunces" | "rounded" | "serif" | "mono" | "geist-mono" | "jetbrains-mono" | "fira-code";
export const UI_FONTS: Record<UiFont, { label: string; stack: string }> = {
  manrope: { label: "Manrope", stack: "'Manrope Variable', -apple-system, system-ui, sans-serif" },
  system: { label: "System (SF Pro)", stack: "-apple-system, BlinkMacSystemFont, 'Geist Variable', system-ui, sans-serif" },
  geist: { label: "Geist", stack: "'Geist Variable', system-ui, sans-serif" },
  inter: { label: "Inter", stack: "'Inter Variable', system-ui, sans-serif" },
  montserrat: { label: "Montserrat", stack: "'Montserrat Variable', system-ui, sans-serif" },
  fraunces: { label: "Fraunces", stack: "'Fraunces Variable', Georgia, serif" },
  rounded: { label: "Rounded (SF Pro Rounded)", stack: "ui-rounded, -apple-system, system-ui, sans-serif" },
  serif: { label: "Serif (New York)", stack: "ui-serif, 'New York', Georgia, serif" },
  mono: { label: "Monospace (SF Mono)", stack: "ui-monospace, 'SF Mono', Menlo, monospace" },
  "geist-mono": { label: "Geist Mono", stack: "'Geist Mono Variable', ui-monospace, Menlo, monospace" },
  "jetbrains-mono": { label: "JetBrains Mono", stack: "'JetBrains Mono Variable', ui-monospace, Menlo, monospace" },
  "fira-code": { label: "Fira Code", stack: "'Fira Code Variable', ui-monospace, Menlo, monospace" },
};
export type CodeFont = "geist-mono" | "jetbrains-mono" | "fira-code" | "mono";
export const CODE_FONTS = {
  "geist-mono": UI_FONTS["geist-mono"],
  "jetbrains-mono": UI_FONTS["jetbrains-mono"],
  "fira-code": UI_FONTS["fira-code"],
  mono: UI_FONTS.mono,
} satisfies Record<CodeFont, { label: string; stack: string }>;
// Root font sizes in pixels. Rem-based text and spacing scale together.
export const DEFAULT_UI_SIZE = 16;
export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 24;

export function fontSizePixels(size: number | undefined, fallback: number): number {
  return size !== undefined && Number.isFinite(size) && size >= FONT_SIZE_MIN && size <= FONT_SIZE_MAX ? size : fallback;
}

// Older configs store percentages. Convert once, preserving their rendered size.
export function uiSizePixels(size: number | undefined): number {
  if (size === undefined || !Number.isFinite(size)) return DEFAULT_UI_SIZE;
  const pixels = [85, 90, 100, 110, 120, 135].includes(size) ? size * 16 / 100 : size;
  return fontSizePixels(pixels, DEFAULT_UI_SIZE);
}

// Dictation languages. Hindi is written in Devanagari. Mixed is English and
// Hindi in one stream, written in Roman letters (Apple's model can't do
// Devanagari for mixed speech).
export type DictationLanguage = "en" | "hi" | "mix";
export const DICTATION_LANGUAGES: Record<DictationLanguage, string> = {
  en: "English",
  hi: "Hindi",
  mix: "English + Hindi",
};
// Hold: talk while the key is down. Tap: press once to start, again to stop.
export type DictationMode = "hold" | "tap";

// The settings in ~/.hive/config.json. The Settings page edits all of them
// except `projects`, which the sidebar manages.
export type Config = {
  theme: Theme;
  lightTheme: string; // palette id used in light mode, from shared/themes.ts
  darkTheme: string; // palette id used in dark mode
  windowOpacity: number; // background tint percentage, 0–100; text stays opaque
  windowBlur: boolean; // macOS desktop material behind the window
  windowBlurAmount: number; // blur radius in points for the desktop behind the window, 0–100
  uiFont: UiFont;
  uiSize: number; // root font size in pixels; older percentages migrate on load
  chatFont: UiFont | "ui"; // "ui" follows the interface font
  chatSize: number;
  codeFont: CodeFont; // chat code blocks, file previews, diffs and note source
  codeSize: number;
  terminalFont: CodeFont;
  terminalSize: number;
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
  autoLearnSkills: boolean; // background reflection after substantive worker turns
  autoSettleHours: number | null; // idle sessions settle after this many hours; null turns it off
  notifications: boolean; // macOS notices when a bee finishes, needs an answer, or fails
  dictationKey: string; // the dictation key, like "Alt+Space"; see lib/shortcut.ts
  dictationMode: DictationMode;
  dictationLanguage: DictationLanguage;
  dictationRemoveFillers: boolean; // drop "um", "uh" and the like
  dictationAddSpace: boolean; // add a space after each dictation
  dictationWords: string[]; // the dictionary: words the speech model should expect
};

// Speech model state for a dictation language, from Apple's asset store.
export type SpeechModelStatus = "unsupported" | "supported" | "downloading" | "installed";

// What the speech helper reports during a dictation. `final` and `volatile`
// cover the whole dictation so far; `volatile` may still change.
export type DictationEvent =
  | { type: "listening" }
  | { type: "level"; peak: number }
  | { type: "text"; final: string; volatile: string }
  | { type: "error"; message: string }
  | { type: "done" };

export const AUTO_COMPACT_MIN = 100_000;
export const AUTO_COMPACT_MAX = 1_000_000;
export const AUTO_SETTLE_MIN_HOURS = 1;
export const AUTO_SETTLE_MAX_HOURS = 90 * 24;

// The settings the Settings page can change.
export type SettingsChange = Partial<Omit<Config, "projects">>;
