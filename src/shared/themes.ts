// Color palettes for the Settings page. Each palette belongs to light or dark
// mode, and the user picks one of each. Beeswax and Night hive are Hive's own
// colors from index.css, so they have no overrides. Every other palette sets
// these CSS variables inline on <html>; the rest (like --card-foreground or
// --ring) follow from them in index.css.
export type Palette = {
  id: string;
  name: string;
  mode: "light" | "dark";
  // For the Settings preview: background, text, accent.
  swatch: [string, string, string];
  colors: Record<string, string>;
};

// Builds a palette from its core colors, in a fixed order so the lists stay short.
function palette(
  id: string,
  name: string,
  mode: "light" | "dark",
  c: {
    background: string;
    foreground: string;
    card: string;
    popover: string;
    primary: string;
    primaryForeground: string;
    secondary: string;
    muted: string;
    mutedForeground: string;
    accent: string;
    destructive: string;
    border: string;
    input: string;
    sidebar: string;
    sidebarForeground: string;
    sidebarAccent: string;
    ask: string;
    bubble: string;
    added: string;
    removed: string;
  },
): Palette {
  const colors: Record<string, string> = {};
  for (const [key, value] of Object.entries(c))
    colors[`--${key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`] = value;
  return { id, name, mode, swatch: [c.background, c.foreground, c.primary], colors };
}

export const PALETTES: Palette[] = [
  {
    id: "beeswax",
    name: "Beeswax",
    mode: "light",
    swatch: ["#fbf6ec", "#2b2117", "#c27408"],
    colors: {},
  },
  palette("github-light", "GitHub Light", "light", {
    background: "#ffffff",
    foreground: "#1f2328",
    card: "#ffffff",
    popover: "#ffffff",
    primary: "#0969da",
    primaryForeground: "#ffffff",
    secondary: "#eff2f5",
    muted: "#f6f8fa",
    mutedForeground: "#59636e",
    accent: "#f6f8fa",
    destructive: "#d1242f",
    border: "#d1d9e0",
    input: "#d1d9e0",
    sidebar: "#f6f8fa",
    sidebarForeground: "#1f2328",
    sidebarAccent: "#eaeef2",
    ask: "#8250df",
    bubble: "#ddf4ff",
    added: "#1a7f37",
    removed: "#d1242f",
  }),
  palette("solarized-light", "Solarized Light", "light", {
    background: "#fdf6e3",
    foreground: "#073642",
    card: "#fefaf0",
    popover: "#fefaf0",
    primary: "#268bd2",
    primaryForeground: "#fdf6e3",
    secondary: "#eee8d5",
    muted: "#eee8d5",
    mutedForeground: "#657b83",
    accent: "#eee8d5",
    destructive: "#dc322f",
    border: "#e4dcc5",
    input: "#d9cfb3",
    sidebar: "#eee8d5",
    sidebarForeground: "#073642",
    sidebarAccent: "#fdf6e3",
    ask: "#6c71c4",
    bubble: "#eee8d5",
    added: "#6b7a00",
    removed: "#dc322f",
  }),
  palette("catppuccin-latte", "Catppuccin Latte", "light", {
    background: "#eff1f5",
    foreground: "#4c4f69",
    card: "#f7f8fa",
    popover: "#f7f8fa",
    primary: "#8839ef",
    primaryForeground: "#eff1f5",
    secondary: "#e6e9ef",
    muted: "#e6e9ef",
    mutedForeground: "#6c6f85",
    accent: "#dce0e8",
    destructive: "#d20f39",
    border: "#ccd0da",
    input: "#bcc0cc",
    sidebar: "#e6e9ef",
    sidebarForeground: "#4c4f69",
    sidebarAccent: "#dce0e8",
    ask: "#1e66f5",
    bubble: "#dce0e8",
    added: "#40a02b",
    removed: "#d20f39",
  }),
  palette("rose-pine-dawn", "Rosé Pine Dawn", "light", {
    background: "#faf4ed",
    foreground: "#575279",
    card: "#fffaf3",
    popover: "#fffaf3",
    primary: "#286983",
    primaryForeground: "#faf4ed",
    secondary: "#f2e9e1",
    muted: "#f2e9e1",
    mutedForeground: "#797593",
    accent: "#f4ede8",
    destructive: "#b4637a",
    border: "#dfdad9",
    input: "#cecacd",
    sidebar: "#f2e9e1",
    sidebarForeground: "#575279",
    sidebarAccent: "#faf4ed",
    ask: "#907aa9",
    bubble: "#f2e9e1",
    added: "#286983",
    removed: "#b4637a",
  }),
  {
    id: "night-hive",
    name: "Night hive",
    mode: "dark",
    swatch: ["#1c1915", "#f2eadc", "#e4a544"],
    colors: {},
  },
  palette("github-dark", "GitHub Dark", "dark", {
    background: "#0d1117",
    foreground: "#e6edf3",
    card: "#151b23",
    popover: "#151b23",
    primary: "#4493f8",
    primaryForeground: "#0d1117",
    secondary: "#212830",
    muted: "#212830",
    mutedForeground: "#9198a1",
    accent: "#262c36",
    destructive: "#f85149",
    border: "#3d444d",
    input: "#3d444d",
    sidebar: "#010409",
    sidebarForeground: "#d1d7e0",
    sidebarAccent: "#151b23",
    ask: "#ab7df8",
    bubble: "#172233",
    added: "#3fb950",
    removed: "#f85149",
  }),
  palette("catppuccin-mocha", "Catppuccin Mocha", "dark", {
    background: "#1e1e2e",
    foreground: "#cdd6f4",
    card: "#181825",
    popover: "#181825",
    primary: "#cba6f7",
    primaryForeground: "#1e1e2e",
    secondary: "#313244",
    muted: "#313244",
    mutedForeground: "#a6adc8",
    accent: "#313244",
    destructive: "#f38ba8",
    border: "#45475a",
    input: "#585b70",
    sidebar: "#181825",
    sidebarForeground: "#bac2de",
    sidebarAccent: "#313244",
    ask: "#89b4fa",
    bubble: "#313244",
    added: "#a6e3a1",
    removed: "#f38ba8",
  }),
  palette("tokyo-night", "Tokyo Night", "dark", {
    background: "#1a1b26",
    foreground: "#c0caf5",
    card: "#1f2335",
    popover: "#1f2335",
    primary: "#7aa2f7",
    primaryForeground: "#1a1b26",
    secondary: "#292e42",
    muted: "#292e42",
    mutedForeground: "#8b93bf",
    accent: "#292e42",
    destructive: "#f7768e",
    border: "#3b4261",
    input: "#414868",
    sidebar: "#16161e",
    sidebarForeground: "#a9b1d6",
    sidebarAccent: "#292e42",
    ask: "#bb9af7",
    bubble: "#292e42",
    added: "#9ece6a",
    removed: "#f7768e",
  }),
  palette("nord", "Nord", "dark", {
    background: "#2e3440",
    foreground: "#eceff4",
    card: "#3b4252",
    popover: "#3b4252",
    primary: "#88c0d0",
    primaryForeground: "#2e3440",
    secondary: "#3b4252",
    muted: "#3b4252",
    mutedForeground: "#a7b0bf",
    accent: "#434c5e",
    destructive: "#bf616a",
    border: "#4c566a",
    input: "#4c566a",
    sidebar: "#292e39",
    sidebarForeground: "#d8dee9",
    sidebarAccent: "#3b4252",
    ask: "#b48ead",
    bubble: "#434c5e",
    added: "#a3be8c",
    removed: "#bf616a",
  }),
  palette("dracula", "Dracula", "dark", {
    background: "#282a36",
    foreground: "#f8f8f2",
    card: "#21222c",
    popover: "#21222c",
    primary: "#bd93f9",
    primaryForeground: "#282a36",
    secondary: "#44475a",
    muted: "#343746",
    mutedForeground: "#9ea6cc",
    accent: "#44475a",
    destructive: "#ff5555",
    border: "#44475a",
    input: "#6272a4",
    sidebar: "#21222c",
    sidebarForeground: "#f8f8f2",
    sidebarAccent: "#343746",
    ask: "#8be9fd",
    bubble: "#44475a",
    added: "#50fa7b",
    removed: "#ff5555",
  }),
  palette("gruvbox-dark", "Gruvbox Dark", "dark", {
    background: "#282828",
    foreground: "#ebdbb2",
    card: "#32302f",
    popover: "#32302f",
    primary: "#fabd2f",
    primaryForeground: "#282828",
    secondary: "#3c3836",
    muted: "#3c3836",
    mutedForeground: "#a89984",
    accent: "#3c3836",
    destructive: "#fb4934",
    border: "#504945",
    input: "#665c54",
    sidebar: "#1d2021",
    sidebarForeground: "#d5c4a1",
    sidebarAccent: "#3c3836",
    ask: "#83a598",
    bubble: "#3c3836",
    added: "#b8bb26",
    removed: "#fb4934",
  }),
  palette("rose-pine", "Rosé Pine", "dark", {
    background: "#191724",
    foreground: "#e0def4",
    card: "#1f1d2e",
    popover: "#1f1d2e",
    primary: "#ebbcba",
    primaryForeground: "#191724",
    secondary: "#26233a",
    muted: "#26233a",
    mutedForeground: "#908caa",
    accent: "#21202e",
    destructive: "#eb6f92",
    border: "#403d52",
    input: "#524f67",
    sidebar: "#16141f",
    sidebarForeground: "#e0def4",
    sidebarAccent: "#26233a",
    ask: "#c4a7e7",
    bubble: "#26233a",
    added: "#9ccfd8",
    removed: "#eb6f92",
  }),
];

// The palette to use for a mode. Falls back to Hive's own when the id is unknown.
export function paletteFor(mode: "light" | "dark", id: string | undefined): Palette {
  const list = PALETTES.filter((p) => p.mode === mode);
  return list.find((p) => p.id === id) ?? list[0]!;
}
