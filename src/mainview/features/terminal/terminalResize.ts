type Size = { cols: number; rows: number };

// PTYs redraw shell prompts on resize. Fit once after layout settles, never
// while hidden or animating, and send only dimensions that actually changed.
export function createTerminalResizer(canResize: () => boolean, fit: () => Size, send: (size: Size) => void, initialSize?: Size) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous = initialSize;
  let disposed = false;
  function now() {
    clearTimeout(timer);
    if (disposed || !canResize()) return;
    const size = fit();
    if (size.cols === previous?.cols && size.rows === previous?.rows) return;
    previous = size;
    send(size);
  }
  return {
    now,
    request() { clearTimeout(timer); if (!disposed) timer = setTimeout(now, 80); },
    dispose() { disposed = true; clearTimeout(timer); },
  };
}
