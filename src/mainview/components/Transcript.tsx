import { useEffect, useRef } from "react";
import type { Block } from "../../shared/bee";
import { BlockRow } from "./BlockRow";

type Props = {
  blocks: Block[];
  empty: React.ReactNode; // shown in the middle while there are no blocks
};

// The chat's messages in a centered reading column. Scrolls to the newest
// block when one is added.
export function Transcript({ blocks, empty }: Props) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [blocks.length]);

  if (blocks.length === 0) {
    return <div className="flex min-h-0 flex-1 items-center justify-center p-8">{empty}</div>;
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-4 px-6 py-6 text-[14.5px] leading-relaxed">
        {blocks.map((b, i) => (
          <BlockRow key={i} block={b} />
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}
