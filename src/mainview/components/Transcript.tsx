import { useEffect, useRef } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Block } from "../../shared/bee";
import { BlockRow } from "./BlockRow";

// The bee's transcript. Scrolls to the newest block.
export function Transcript({ blocks }: { blocks: Block[] }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [blocks.length]);

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="space-y-2 p-3 text-sm">
        {blocks.map((b, i) => (
          <BlockRow key={i} block={b} />
        ))}
        <div ref={endRef} />
      </div>
    </ScrollArea>
  );
}
