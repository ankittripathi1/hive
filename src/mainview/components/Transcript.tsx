import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy, Undo2 } from "lucide-react";
import type { Block } from "../../shared/bee";
import { BlockRow } from "./BlockRow";
import { Thinking } from "./Thinking";

type Props = {
  blocks: Block[];
  busy: boolean; // a turn is running, so the last turn is still live
  empty: React.ReactNode; // shown in the middle while there are no blocks
  onRewind?: (block: Block) => Promise<void>; // cuts the chat back to before this user message
};

// One agent turn: its work (tool calls and in-between text) and its final
// answer, which is the last text when the turn is done.
type Turn = { kind: "turn"; work: Block[]; answer?: Extract<Block, { kind: "text" }>; live: boolean };

// Splits the transcript into the user's messages, notes, and agent turns.
// A turn is a run of "text" and "tool" blocks. While the last turn is still
// running, all of it counts as work, since its answer isn't known yet.
function toTurns(blocks: Block[], busy: boolean): (Block | Turn)[] {
  const out: (Block | Turn)[] = [];
  let run: Block[] = [];
  const flush = (live: boolean) => {
    if (run.length === 0) return;
    const last = run.at(-1)!;
    const answer = !live && last.kind === "text" ? last : undefined;
    out.push({ kind: "turn", work: answer ? run.slice(0, -1) : run, answer, live });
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

// Follow output while reading the latest messages; leave older messages in place.
export function Transcript({ blocks, busy, empty, onRewind }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [newActivity, setNewActivity] = useState(false);

  function jumpToLatest() {
    const el = viewport.current;
    if (!el || !el.clientHeight) return;
    following.current = true;
    el.scrollTop = el.scrollHeight;
    setNewActivity(false);
  }

  useLayoutEffect(() => {
    if (following.current) jumpToLatest();
    else setNewActivity(true);
  }, [blocks, busy]);

  // Streaming text, images and the composer can change height without a new block.
  useLayoutEffect(() => {
    if (!viewport.current || !content.current) return;
    const observer = new ResizeObserver(() => {
      if (following.current) jumpToLatest();
    });
    observer.observe(viewport.current);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [blocks.length === 0]);

  if (blocks.length === 0) {
    return <div className="flex min-h-0 flex-1 items-center justify-center p-8">{empty}</div>;
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={viewport}
        className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]"
        onScroll={(event) => {
          const el = event.currentTarget;
          if (!el.clientHeight) return;
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
          if (following.current) setNewActivity(false);
        }}
      >
        <div ref={content} className="mx-auto w-full max-w-4xl space-y-5 px-6 py-6 text-[0.9375rem] leading-relaxed">
          {toTurns(blocks, busy).map((item, i) =>
            item.kind === "turn" ? (
              <div key={i} className="space-y-2">
                {item.work.length > 0 && <Thinking work={item.work} live={item.live} />}
                {item.answer && (
                  <div className="group space-y-1">
                    <BlockRow block={item.answer} />
                    <MessageActions block={item.answer} />
                  </div>
                )}
              </div>
            ) : item.kind === "user" ? (
              <div key={i} className="group space-y-1">
                <BlockRow block={item} />
                <MessageActions
                  block={item}
                  onRewind={!busy && item.nativeId && onRewind ? () => onRewind(item) : undefined}
                />
              </div>
            ) : (
              <BlockRow key={i} block={item} />
            ),
          )}
        </div>
      </div>
      <div data-visible={newActivity} aria-hidden={!newActivity} className="hive-new-activity pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button disabled={!newActivity} tabIndex={newActivity ? 0 : -1} onClick={jumpToLatest} className={`${newActivity ? "pointer-events-auto" : "pointer-events-none"} flex items-center gap-2 rounded-full border bg-popover px-3 py-2 text-xs font-medium shadow-md focus-visible:outline-2 focus-visible:outline-ring`}>
            New activity <ArrowDown aria-hidden className="size-3.5" />
          </button>
      </div>
    </div>
  );
}

type ActionsProps = { block: Extract<Block, { kind: "user" | "text" }>; onRewind?: () => Promise<void> };

// Copy, and for the user's own messages Rewind, shown when hovering a message.
// Rewind asks for a second click, since it removes everything after the message.
function MessageActions({ block, onRewind }: ActionsProps) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const button = "flex h-6 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div className={`flex items-center gap-0.5 ${block.kind === "user" ? "justify-end" : ""}`}>
      <div className={`flex items-center gap-0.5 ${confirming || error ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
        <button
          type="button"
          className={button}
          aria-label="Copy message"
          title="Copy"
          onClick={() => navigator.clipboard.writeText(block.text).then(() => setCopied(true))}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </button>
        {onRewind && (
          <button
            type="button"
            className={`${button} ${confirming ? "bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive" : ""}`}
            title="Remove this message and everything after it, then edit it in the composer. Changed files stay as they are."
            onBlur={() => setConfirming(false)}
            onClick={async () => {
              if (!confirming) return setConfirming(true);
              setConfirming(false);
              setError("");
              try {
                await onRewind();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <Undo2 className="size-3.5" />
            {confirming ? "Rewind to here?" : "Rewind"}
          </button>
        )}
      </div>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
