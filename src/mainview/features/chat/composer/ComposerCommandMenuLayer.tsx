import { type ReactNode, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

type ComposerCommandMenuPosition = {
  bottom: number;
  left: number;
  maxHeight: number;
  width: number;
};

// Space kept between the top of the menu and the top of the window.
const TOP_GAP = 24;

// Draws the composer command menu in document.body, fixed right above the
// anchor (the composer box) and just as wide, so no parent can clip it. It
// measures again when the window resizes, anything scrolls, or the anchor or
// one of its parents changes size.
export function ComposerCommandMenuLayer({
  anchor,
  children,
}: {
  anchor: HTMLElement | null;
  children: ReactNode;
}) {
  const [position, setPosition] = useState<ComposerCommandMenuPosition | null>(
    null,
  );

  useLayoutEffect(() => {
    if (!anchor) {
      setPosition(null);
      return;
    }

    const update = () => {
      const rect = anchor.getBoundingClientRect();
      const next = {
        bottom: window.innerHeight - rect.top,
        left: rect.left,
        maxHeight: Math.max(96, rect.top - TOP_GAP),
        width: rect.width,
      };

      setPosition((current) =>
        current &&
        current.bottom === next.bottom &&
        current.left === next.left &&
        current.maxHeight === next.maxHeight &&
        current.width === next.width
          ? current
          : next,
      );
    };

    update();

    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    const observer = new ResizeObserver(update);
    for (let el: HTMLElement | null = anchor; el; el = el.parentElement)
      observer.observe(el);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [anchor]);

  if (!position) return null;

  return createPortal(
    <div className="fixed z-40 flex flex-col" style={position}>
      {children}
    </div>,
    document.body,
  );
}
