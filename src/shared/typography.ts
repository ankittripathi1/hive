import { CODE_FONTS, UI_FONTS, fontSizePixels, uiSizePixels, type Config } from "./config";

type TypographySettings = Partial<Pick<Config, "uiFont" | "uiSize" | "chatFont" | "chatSize" | "codeFont" | "codeSize" | "terminalFont" | "terminalSize">>;

// CSS variables keep the four text surfaces independent, including before RPC loads.
export function typographyStyle(settings: TypographySettings) {
  const fontFamily = (UI_FONTS[settings.uiFont ?? "manrope"] ?? UI_FONTS.manrope).stack;
  return {
    fontFamily,
    fontSize: `${uiSizePixels(settings.uiSize)}px`,
    variables: {
      "--font-sans": fontFamily,
      "--font-chat": settings.chatFont && settings.chatFont !== "ui" ? (UI_FONTS[settings.chatFont] ?? UI_FONTS.manrope).stack : fontFamily,
      "--chat-font-size": `${fontSizePixels(settings.chatSize, 14)}px`,
      "--font-mono": (CODE_FONTS[settings.codeFont ?? "geist-mono"] ?? CODE_FONTS["geist-mono"]).stack,
      "--code-font-size": `${fontSizePixels(settings.codeSize, 12)}px`,
      "--font-terminal": (CODE_FONTS[settings.terminalFont ?? "geist-mono"] ?? CODE_FONTS["geist-mono"]).stack,
      "--terminal-font-size": `${fontSizePixels(settings.terminalSize, 13)}px`,
    },
  };
}
