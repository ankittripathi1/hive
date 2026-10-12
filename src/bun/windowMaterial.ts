import { dlopen, FFIType } from "bun:ffi";
import { BrowserWindow, PATHS } from "electrobun/main";
import { join } from "node:path";
import type { Config } from "../shared/config";

const symbols = {
  hiveSetWindowMaterial: { args: [FFIType.ptr, FFIType.bool, FFIType.i32, FFIType.double], returns: FFIType.void },
} as const;
let helper: ReturnType<typeof dlopen<typeof symbols>> | undefined;

// Native materials are macOS-only. Other platforms retain the solid window.
export function applyWindowMaterial(window: BrowserWindow, config: Config) {
  if (process.platform !== "darwin" || !window.ptr) return;
  try {
    helper ??= dlopen(join(PATHS.RESOURCES_FOLDER, "app/native/libhive-window-material.dylib"), symbols);
    helper.symbols.hiveSetWindowMaterial(window.ptr, config.windowOpacity < 100 && config.windowBlur && config.windowBlurAmount > 0,
      config.theme === "dark" ? 1 : config.theme === "light" ? 0 : -1, config.windowBlurAmount / 100);
  } catch (error) {
    console.warn("Window material unavailable:", error);
  }
}
