export const CHAT_MIN_WIDTH = 420;
export const PREVIEW_MIN_WIDTH = 320;

// Use the measured workspace width, after the navigation panes have taken space.
export function previewLayout(width: number, preferredWidth: number): { stacked: boolean; size: number | string } {
  if (width < 840) return { stacked: true, size: "45%" };
  const preferred = Number.isFinite(preferredWidth) && preferredWidth > 0 ? preferredWidth : width * 0.42;
  return { stacked: false, size: Math.max(PREVIEW_MIN_WIDTH, Math.min(preferred, width - CHAT_MIN_WIDTH)) };
}
