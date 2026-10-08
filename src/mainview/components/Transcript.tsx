import { useEffect, useRef } from "react";
import type { Block } from "../../shared/bee";
import { BlockRow } from "./BlockRow";
import { Thinking } from "./Thinking";

type Props = {
  blocks: Block[];
  busy: boolean; // a turn is running, so the last turn is still live
  empty: React.ReactNode; // shown in the middle while there are no blocks
};

// One agent turn: its work (tool calls and in-between text) and its final
// answer, which is the last text when the turn is done.
type Turn = { kind: "turn"; work: Block[]; answer?: Block; live: boolean };

// Splits the transcript into the user's messages, notes, and agent turns.
// A turn is a run of "text" and "tool" blocks. While the last turn is still
// running, all of it counts as work, since its answer isn't known yet.
function toTurns(blocks: Block[], busy: boolean): (Block | Turn)[] {
  const out: (Block | Turn)[] = [];
  let run: Block[] = [];
  const flush = (live: boolean) => {
    if (run.length === 0) return;
    const last = run.at(-1)!;
    const answered = !live && last.kind === "text";
    out.push({ kind: "turn", work: answered ? run.slice(0, -1) : run, answer: answered ? last : undefined, live });
    run = [];
  };
  for (const b of blocks) {
    if (b.kind === "text" || b.kind === "tool") run.push(b);
    else {
      flush(false);
      out.push(b);
    }
  }
  flush(busy);
  return out;
}

// The chat's messages, across the full width of the chat. Scrolls to the newest
// block when one is added.
export function Transcript({ blocks, busy, empty }: Props) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [blocks.length]);

  if (blocks.length === 0) {
    return <div className="flex min-h-0 flex-1 items-center justify-center p-8">{empty}</div>;
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="space-y-4 px-6 py-6 text-[14.5px] leading-relaxed">
        {toTurns(blocks, busy).map((item, i) =>
          item.kind === "turn" ? (
            <div key={i} className="space-y-2">
              {item.work.length > 0 && <Thinking work={item.work} live={item.live} />}
              {item.answer && <BlockRow block={item.answer} />}
            </div>
          ) : (
            <BlockRow key={i} block={item} />
          ),
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
