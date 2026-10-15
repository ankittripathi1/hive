import { dlopen, FFIType } from "bun:ffi";
import { BrowserWindow, PATHS } from "electrobun/main";
import { join } from "node:path";
import type { Config } from "../shared/config";

const LIBRARY = "app/native/libhive-window-material.dylib";

// The native side reads 1 as dark, 0 as light, and anything else as follow the system.
const APPEARANCE = { light: 0, dark: 1, system: -1 } as const;

const symbols = {
  hiveSetWindowMaterial: { args: [FFIType.ptr, FFIType.i32, FFIType.i32], returns: FFIType.void },
} as const;

let helper: ReturnType<typeof dlopen<typeof symbols>> | undefined;

function loadHelper() {
  helper ??= dlopen(join(PATHS.RESOURCES_FOLDER, LIBRARY), symbols);
  return helper;
}

// Native materials are macOS-only. Other platforms retain the solid window.
// The blur only shows when the window is see-through; a radius of 0 turns it off.
export function applyWindowMaterial(window: BrowserWindow, config: Config) {
  if (process.platform !== "darwin" || !window.ptr) return;

  const blurOn = config.windowOpacity < 100 && config.windowBlur;
  const radius = blurOn ? Math.round(config.windowBlurAmount) : 0;
  const appearance = APPEARANCE[config.theme] ?? APPEARANCE.system;

  try {
    loadHelper().symbols.hiveSetWindowMaterial(window.ptr, appearance, radius);
  } catch (error) {
    console.warn("Window material unavailable:", error);
  }
}
