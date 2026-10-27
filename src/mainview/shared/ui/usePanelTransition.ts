import { useEffect, useState } from "react";

export const PANEL_SLIDE_MS = 400;

// Keep closing content mounted until the size transition finishes. A rapid
// reversal restarts the timer while CSS continues from the current size.
export function usePanelTransition(open: boolean) {
  const [previous, setPrevious] = useState(open);
  const [sliding, setSliding] = useState(false);
  if (previous !== open) {
    setPrevious(open);
    setSliding(true);
  }
  useEffect(() => {
    if (!sliding) return;
    const timer = setTimeout(() => setSliding(false), PANEL_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open, sliding]);
  return { sliding, present: open || sliding };
}
