import { useEffect } from "react";
import type { Config } from "../../shared/config";
import { paletteFor, PALETTES } from "../../shared/themes";

// Every CSS variable any palette sets, so switching palettes clears the old ones.
const PALETTE_VARS = [...new Set(PALETTES.flatMap((p) => Object.keys(p.colors)))];

// Applies the light/dark mode and that mode's palette. System mode follows OS
// changes while Hive is open. Config stays the source of truth; a small local
// cache lets index.html paint the right colors before the desktop RPC responds.
export function useTheme(settings: Pick<Config, "theme" | "lightTheme" | "darkTheme"> | undefined) {
  const mode = settings?.theme;
  const light = settings?.lightTheme;
  const dark = settings?.darkTheme;

  useEffect(() => {
    if (!mode) return;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = mode === "dark" || (mode === "system" && system.matches);
      const root = document.documentElement;
      root.classList.toggle("dark", isDark);
      root.style.colorScheme = isDark ? "dark" : "light";
      for (const name of PALETTE_VARS) root.style.removeProperty(name);
      const colors = paletteFor(isDark ? "dark" : "light", isDark ? dark : light).colors;
      for (const [name, value] of Object.entries(colors)) root.style.setProperty(name, value);
      try {
        localStorage.setItem("hive-theme", JSON.stringify({ dark: isDark, colors }));
      } catch {
        /* Theme still works without storage. */
      }
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [mode, light, dark]);
}
