import { useEffect, useRef } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { BeeEvent } from "../../bun/engines/types";
import { EventRow } from "./EventRow";

// The bee's live transcript. Scrolls to the newest event.
export function Transcript({ events }: { events: BeeEvent[] }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [events.length]);

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="space-y-2 p-3 text-sm">
        {events.map((e, i) => (
          <EventRow key={i} event={e} />
        ))}
        <div ref={endRef} />
      </div>
    </ScrollArea>
  );
}
