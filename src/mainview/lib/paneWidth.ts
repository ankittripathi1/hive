// Keep the inspector readable without squeezing the conversation out of view.
export function paneWidth(requested: number, available: number): number {
  const maximum = Math.max(0, available - Math.min(360, available / 2));
  const minimum = Math.min(320, maximum);
  return Math.min(maximum, Math.max(minimum, requested));
}
