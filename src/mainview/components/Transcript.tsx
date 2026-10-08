import { useEffect, useRef } from "react";
import type { Block } from "../../shared/bee";
import { BlockRow } from "./BlockRow";
import { ToolGroup, type ToolBlock } from "./ToolCard";

type Props = {
  blocks: Block[];
  empty: React.ReactNode; // shown in the middle while there are no blocks
};

// Folds two or more tool calls in a row into one array, so they show as a
// single ToolGroup line. Every other block stays as it is.
function groupTools(blocks: Block[]): (Block | ToolBlock[])[] {
  const out: (Block | ToolBlock[])[] = [];
  let run: ToolBlock[] = [];
  const flush = () => {
    if (run.length === 1) out.push(run[0]);
    else if (run.length > 1) out.push(run);
    run = [];
  };
  for (const b of blocks) {
    if (b.kind === "tool") run.push(b);
    else {
      flush();
      out.push(b);
    }
  }
  flush();
  return out;
}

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
        {groupTools(blocks).map((item, i) =>
          Array.isArray(item) ? <ToolGroup key={i} blocks={item} /> : <BlockRow key={i} block={item} />,
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
