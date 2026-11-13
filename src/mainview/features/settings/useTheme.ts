import { useEffect, useMemo } from "react";
import type { Config } from "@shared/config";
import { typographyStyle } from "@shared/typography";
import { paletteFor, PALETTES } from "@shared/themes";

// Every CSS variable any palette sets, so switching palettes clears the old ones.
const PALETTE_VARS = [...new Set(PALETTES.flatMap((p) => Object.keys(p.colors)))];

// Applies the light/dark mode and that mode's palette. System mode follows OS
// changes while Hive is open. Config stays the source of truth; a small local
// cache lets index.html paint the right colors before the desktop RPC responds.
export function useTheme(settings: Pick<Config, "theme" | "lightTheme" | "darkTheme" | "windowOpacity"> | undefined) {
  const mode = settings?.theme;
  const light = settings?.lightTheme;
  const dark = settings?.darkTheme;
  const opacity = settings?.windowOpacity ?? 100;

  useEffect(() => {
    if (!mode) return;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = mode === "dark" || (mode === "system" && system.matches);
      const root = document.documentElement;
      const surfaceOpacity = `${Math.min(100, Math.max(0, opacity))}%`;
      root.style.setProperty("--window-opacity", surfaceOpacity);
      root.classList.toggle("dark", isDark);
      root.classList.toggle("see-through", opacity < 100);
      root.style.colorScheme = isDark ? "dark" : "light";
      for (const name of PALETTE_VARS) root.style.removeProperty(name);
      const colors = paletteFor(isDark ? "dark" : "light", isDark ? dark : light).colors;
      for (const [name, value] of Object.entries(colors)) root.style.setProperty(name, value);
      try {
        localStorage.setItem("hive-theme", JSON.stringify({ dark: isDark, colors, opacity: surfaceOpacity }));
      } catch {
        /* Theme still works without storage. */
      }
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [mode, light, dark, opacity]);
}

// Applies the font and text size to the whole window. Sizes are in rem, so
// changing the root font size scales text and spacing together. Like the
// theme, a local cache lets index.html apply them before the RPC responds.
export function useTypography(settings: Config | undefined) {
  const type = useMemo(() => settings ? typographyStyle(settings) : undefined, [settings?.uiFont, settings?.uiSize, settings?.chatFont, settings?.chatSize, settings?.codeFont, settings?.codeSize, settings?.terminalFont, settings?.terminalSize]);

  useEffect(() => {
    if (!type) return;
    const root = document.documentElement;
    Object.assign(root.style, { fontFamily: type.fontFamily, fontSize: type.fontSize });
    for (const [name, value] of Object.entries(type.variables)) root.style.setProperty(name, value);
    try {
      localStorage.setItem("hive-type", JSON.stringify(type));
    } catch {
      /* Fonts still work without storage. */
    }
  }, [type]);
}
