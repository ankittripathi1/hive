// Based on Proximity Sidebar from RareUI by Swami Malode (https://www.rareui.com/components/proximitysidebar).
// MIT + Commons Clause + Attribution license: keep this credit, don't sell it.

import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/utils";

type Props = {
  viewport: React.RefObject<HTMLDivElement | null>; // the transcript's scroll box
  labels: string[]; // one per user message, in order; message i has data-minimap={i}
};

const RADIUS = 40; // px from the pointer where dashes start to grow
const BASE = 10; // dash width at rest
const BUMP = 14; // extra width right under the pointer

// A column of dashes on the right edge of the chat, one per message you sent.
// Dashes near the pointer grow, the hovered one shows its message, and a click
// scrolls to it. The message you're reading has a darker dash.
export function ChatMinimap({ viewport, labels }: Props) {
  const dashes = useRef<(HTMLButtonElement | null)[]>([]);
  const [widths, setWidths] = useState<number[]>([]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [active, setActive] = useState(0);

  // The active message is the last one whose top is above 40% of the view.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const anchor = el.getBoundingClientRect().top + el.clientHeight * 0.4;
      let next = 0;
      el.querySelectorAll<HTMLElement>("[data-minimap]").forEach((node) => {
        if (node.getBoundingClientRect().top <= anchor) next = Number(node.dataset.minimap);
      });
      setActive(next);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", schedule, { passive: true });
    return () => {
      el.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [viewport, labels.length]);

  function track(y: number) {
    let nearest: number | null = null;
    let best = RADIUS / 2;
    setWidths(
      labels.map((_, i) => {
        const rect = dashes.current[i]?.getBoundingClientRect();
        if (!rect) return BASE;
        const distance = Math.abs(y - (rect.top + rect.height / 2));
        if (distance < best) [best, nearest] = [distance, i];
        return BASE + BUMP * Math.max(0, 1 - distance / RADIUS);
      }),
    );
    setHovered(nearest);
  }

  function jump(i: number) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.current
      ?.querySelector(`[data-minimap="${i}"]`)
      ?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }

  if (labels.length < 2) return null;
  return (
    <nav
      aria-label="Your messages"
      className="absolute top-1/2 right-1 hidden w-6 -translate-y-1/2 flex-col @min-[36rem]:flex"
      style={{ height: `min(${labels.length * 12}px, 60%)` }}
      onPointerMove={(e) => track(e.clientY)}
      onPointerLeave={() => {
        setWidths([]);
        setHovered(null);
      }}
    >
      {labels.map((label, i) => (
        <button
          key={i}
          ref={(node) => {
            dashes.current[i] = node;
          }}
          type="button"
          aria-label={`Go to: ${label}`}
          aria-current={i === active ? "location" : undefined}
          className="group relative flex min-h-0 flex-1 items-center justify-end outline-none"
          onFocus={() => setHovered(i)}
          onBlur={() => setHovered(null)}
          onClick={() => jump(i)}
        >
          <span
            className={cn(
              "block h-px rounded-full transition-[width,background-color] duration-150 ease-out group-focus-visible:ring-2 group-focus-visible:ring-ring motion-reduce:transition-none",
              i === active || i === hovered ? "bg-foreground" : "bg-muted-foreground/40",
            )}
            style={{ width: widths[i] ?? BASE }}
          />
          {i === hovered && (
            <span className="pointer-events-none absolute top-1/2 right-full mr-2 max-w-72 -translate-y-1/2 truncate rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
              {label}
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
