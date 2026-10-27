// Keep the latest message visible through streaming and pane resizes, but let
// scrolling into older messages suspend following until the user returns.
export function observeTranscriptScroll(viewport: HTMLElement, content: HTMLElement, onLatest: () => void) {
  let following = true;
  let width = viewport.clientWidth;
  let height = viewport.clientHeight;
  let scrollHeight = viewport.scrollHeight;

  function rememberLayout() {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    scrollHeight = viewport.scrollHeight;
  }

  function jumpToLatest() {
    if (!viewport.clientHeight) return;
    following = true;
    viewport.scrollTop = viewport.scrollHeight;
    rememberLayout();
    onLatest();
  }

  function onScroll() {
    if (!viewport.clientHeight) return;
    // Reflow can dispatch scroll before ResizeObserver. Preserve the previous
    // reading mode instead of interpreting that event as scrolling away.
    if (width !== viewport.clientWidth || height !== viewport.clientHeight || scrollHeight !== viewport.scrollHeight) {
      if (following) jumpToLatest();
      rememberLayout();
      return;
    }
    following = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
    if (following) onLatest();
  }

  // An upward wheel/trackpad gesture wins even when streamed text reflows in
  // the same frame, before its scroll event has reached the viewport.
  function onWheel(event: WheelEvent) {
    if (event.deltaY < 0) following = false;
  }

  const observer = new ResizeObserver(() => {
    if (following) jumpToLatest();
    if (viewport.clientHeight) rememberLayout();
  });
  observer.observe(viewport);
  observer.observe(content);
  viewport.addEventListener("scroll", onScroll, { passive: true });
  viewport.addEventListener("wheel", onWheel, { passive: true });
  jumpToLatest();

  return {
    get following() { return following; },
    jumpToLatest,
    disconnect() {
      observer.disconnect();
      viewport.removeEventListener("scroll", onScroll);
      viewport.removeEventListener("wheel", onWheel);
    },
  };
}
