// Color palettes for the Settings page. Each palette belongs to light or dark
// mode, and the user picks one of each. Beeswax uses the base colors from
// index.css, so it has no overrides. Every other palette sets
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
  palette("porcelain", "Porcelain", "light", {
    background: "#fafafa", foreground: "#242424", card: "#ffffff", popover: "#ffffff",
    primary: "#353535", primaryForeground: "#ffffff", secondary: "#e8e8e8",
    muted: "#efefef", mutedForeground: "#666666", accent: "#e8e8e8",
    destructive: "#b42318", border: "#d8d8d8", input: "#b8b8b8",
    sidebar: "#f0f0f0", sidebarForeground: "#393939", sidebarAccent: "#dedede",
    ask: "#0969da", bubble: "#e8e8e8", added: "#26723d", removed: "#b42318",
  }),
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
  // Linear-inspired neutrals with a restrained indigo accent.
  palette("linear-light", "Linear Light", "light", {
    background: "#ffffff", foreground: "#222326", card: "#ffffff", popover: "#ffffff",
    primary: "#5e6ad2", primaryForeground: "#ffffff", secondary: "#eeeef0",
    muted: "#f4f5f8", mutedForeground: "#65666d", accent: "#e9e9ed",
    destructive: "#c03642", border: "#e2e2e6", input: "#c9c9d0",
    sidebar: "#f7f7f8", sidebarForeground: "#4b4c53", sidebarAccent: "#e9e9ed",
    ask: "#515fc0", bubble: "#eeeef4", added: "#287b49", removed: "#c03642",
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
  // Made for reading: dark ink on warm paper, with calm accents.
  palette("flexoki-light", "Flexoki Light", "light", {
    background: "#fffcf0",
    foreground: "#100f0f",
    card: "#fffcf0",
    popover: "#fffcf0",
    primary: "#205ea6",
    primaryForeground: "#fffcf0",
    secondary: "#e6e4d9",
    muted: "#f2f0e5",
    mutedForeground: "#6f6e69",
    accent: "#e6e4d9",
    destructive: "#af3029",
    border: "#dad8ce",
    input: "#cecdc3",
    sidebar: "#f2f0e5",
    sidebarForeground: "#100f0f",
    sidebarAccent: "#e6e4d9",
    ask: "#5e409d",
    bubble: "#e6e4d9",
    added: "#66800b",
    removed: "#af3029",
  }),
  // Built for WCAG AAA contrast (7:1 or more for main text), on a soft paper tint.
  palette("modus-operandi", "Modus Operandi", "light", {
    background: "#fbf7f0",
    foreground: "#000000",
    card: "#fbf7f0",
    popover: "#fbf7f0",
    primary: "#0031a9",
    primaryForeground: "#ffffff",
    secondary: "#efe9dd",
    muted: "#efe9dd",
    mutedForeground: "#595959",
    accent: "#e3dbca",
    destructive: "#a60000",
    border: "#c9b9b0",
    input: "#9f9f9f",
    sidebar: "#efe9dd",
    sidebarForeground: "#000000",
    sidebarAccent: "#e3dbca",
    ask: "#721045",
    bubble: "#e3dbca",
    added: "#006800",
    removed: "#a60000",
  }),
  // Reading palettes: tinted surfaces, dark text and restrained accents.
  palette("paper-light", "Paper", "light", {
    background: "#f7f3e8", foreground: "#302c25", card: "#fcf9f2", popover: "#fcf9f2",
    primary: "#7b542d", primaryForeground: "#ffffff", secondary: "#e8e1d2",
    muted: "#eee8dc", mutedForeground: "#615d57", accent: "#e5dccb",
    destructive: "#aa3b3b", border: "#d7cebd", input: "#b9ad97",
    sidebar: "#efe9dd", sidebarForeground: "#504a40", sidebarAccent: "#e1d8c8",
    ask: "#2f6394", bubble: "#eae1d2", added: "#386e46", removed: "#aa3b3b",
  }),
  palette("sage-light", "Sage", "light", {
    background: "#f1f5ee", foreground: "#27362c", card: "#f8faf5", popover: "#f8faf5",
    primary: "#37604a", primaryForeground: "#ffffff", secondary: "#dfe7db",
    muted: "#e7ede3", mutedForeground: "#586452", accent: "#dae4d6",
    destructive: "#a73c43", border: "#cbd7c7", input: "#a4b69f",
    sidebar: "#e8eee3", sidebarForeground: "#3a4b3d", sidebarAccent: "#d7e2d4",
    ask: "#38628c", bubble: "#dfe8d9", added: "#346b42", removed: "#a73c43",
  }),
  palette("mist-light", "Mist", "light", {
    background: "#f2f4f7", foreground: "#253244", card: "#fafbfd", popover: "#fafbfd",
    primary: "#365c89", primaryForeground: "#ffffff", secondary: "#dfe5ed",
    muted: "#e8edf3", mutedForeground: "#536176", accent: "#dce3ed",
    destructive: "#af394c", border: "#cbd4e0", input: "#a3b1c5",
    sidebar: "#e9edf3", sidebarForeground: "#3d4c61", sidebarAccent: "#d9e1ec",
    ask: "#63508c", bubble: "#dfe7f2", added: "#2e704b", removed: "#af394c",
  }),
  // Beeswax at night: warm brown-black surfaces, cream text and a brighter
  // honey. The default dark palette; index.css repeats these values in .dark.
  palette("beeswax-dark", "Beeswax Dark", "dark", {
    background: "#1a1510", foreground: "#ece1cc", card: "#211b14", popover: "#2a2219",
    primary: "#e3a03a", primaryForeground: "#1a1209", secondary: "#2e251b",
    muted: "#261f17", mutedForeground: "#a8957a", accent: "#30271c",
    destructive: "#f0805f", border: "#352b20", input: "#4d3f2e",
    sidebar: "#14100c", sidebarForeground: "#d8cbb3", sidebarAccent: "#2b2318",
    ask: "#8fb3e0", bubble: "#2e251b", added: "#9cc47f", removed: "#f0806b",
  }),
  // Neutral surfaces inspired by the MonoCode reference; color marks meaning.
  palette("mono-dark", "Mono Dark", "dark", {
    background: "#121212", foreground: "#e0e0e0", card: "#181818", popover: "#202020",
    primary: "#d4d4d4", primaryForeground: "#141414", secondary: "#252525",
    muted: "#202020", mutedForeground: "#a0a0a0", accent: "#292929",
    destructive: "#f28b82", border: "#2d2d2d", input: "#454545",
    sidebar: "#0d0d0d", sidebarForeground: "#cccccc", sidebarAccent: "#242424",
    ask: "#8ab4f8", bubble: "#232323", added: "#81c995", removed: "#f28b82",
  }),
  palette("linear-dark", "Linear Dark", "dark", {
    background: "#19191b", foreground: "#f4f5f8", card: "#202022", popover: "#262629",
    primary: "#9298ed", primaryForeground: "#19191b", secondary: "#2c2c30",
    muted: "#242427", mutedForeground: "#a1a1aa", accent: "#303034",
    destructive: "#f08088", border: "#343438", input: "#48484e",
    sidebar: "#141416", sidebarForeground: "#b5b5bd", sidebarAccent: "#29292d",
    ask: "#a2a8f5", bubble: "#292930", added: "#7bc49b", removed: "#f08088",
  }),
  palette("slate-dark", "Slate Night", "dark", {
    background: "#1b222d", foreground: "#e4eaf2", card: "#222c39", popover: "#293444",
    primary: "#9cbef0", primaryForeground: "#182130", secondary: "#2c3747",
    muted: "#252f3d", mutedForeground: "#a6b4c7", accent: "#334054",
    destructive: "#ef9b9f", border: "#3a475b", input: "#53647d",
    sidebar: "#171d27", sidebarForeground: "#bac8dc", sidebarAccent: "#2c384a",
    ask: "#c0b0ed", bubble: "#29374b", added: "#9dcea8", removed: "#ef9b9f",
  }),
  palette("forest-dark", "Forest Night", "dark", {
    background: "#17241e", foreground: "#e2ede3", card: "#1d2c24", popover: "#24372c",
    primary: "#a4c49a", primaryForeground: "#17241e", secondary: "#2b3d31",
    muted: "#233329", mutedForeground: "#adbfaf", accent: "#324739",
    destructive: "#efa5a2", border: "#354b3d", input: "#526d59",
    sidebar: "#132019", sidebarForeground: "#bdcdbd", sidebarAccent: "#2a3d30",
    ask: "#a5c9e0", bubble: "#293f2f", added: "#a4d29a", removed: "#efa5a2",
  }),
  palette("dusk-dark", "Dusk", "dark", {
    background: "#25212a", foreground: "#eee6ee", card: "#2d2733", popover: "#352e3c",
    primary: "#cdb1df", primaryForeground: "#251e2c", secondary: "#3b3243",
    muted: "#312a37", mutedForeground: "#c0afc6", accent: "#44394c",
    destructive: "#eda5af", border: "#4b4053", input: "#6c5b75",
    sidebar: "#201c25", sidebarForeground: "#d0bed5", sidebarAccent: "#3c3245",
    ask: "#b0c9ef", bubble: "#3b3045", added: "#b1cfa3", removed: "#eda5af",
  }),
];

// Unknown or retired palette ids fall back to the first palette for that mode.
export function paletteFor(mode: "light" | "dark", id: string | undefined): Palette {
  const list = PALETTES.filter((p) => p.mode === mode);
  return list.find((p) => p.id === id) ?? list[0]!;
}
