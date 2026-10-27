import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy, Pencil, Undo2 } from "lucide-react";
import type { Block, ProviderInfo, TurnActivity } from "@shared/bee";
import { modelName } from "@/shared/format";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import { BlockRow } from "./BlockRow";
import { ChatMinimap } from "./ChatMinimap";
import { Thinking } from "./Thinking";
import { observeTranscriptScroll } from "./transcriptScroll";
import { SHOW_TURN_EVENT, type ShowTurn } from "@/features/attention/attention";

type Props = {
  beeId?: string; // lets the attention inbox scroll this transcript to a turn
  blocks: Block[];
  busy: boolean; // a turn is running, so the last turn is still live
  draft?: string; // text the agent is still writing, shown as the live turn's answer
  providers?: ProviderInfo[];
  sessionModel?: string; // fallback for older responses without saved model metadata
  empty: React.ReactNode; // shown in the middle while there are no blocks
  onRewind?: (block: Block) => Promise<void>; // cuts the chat back to before this user message
  onEdit?: (block: Block, text: string) => Promise<void>; // rewinds, then sends the edited text
};

type UserBlock = Extract<Block, { kind: "user" }>;

// One agent turn: its work (tool calls and in-between text) and its final
// answer, which is the last text when the turn is done.
type Turn = { kind: "turn"; work: Block[]; answer?: Extract<Block, { kind: "text" }>; live: boolean; activity?: TurnActivity };

// Splits the transcript into the user's messages, notes, and agent turns.
// A turn is a run of "text" and "tool" blocks. While the last turn is still
// running, all of it counts as work, since its answer isn't known yet; the
// draft being written shows as its answer until it is saved.
function toTurns(blocks: Block[], busy: boolean, draft = ""): (Block | Turn)[] {
  const out: (Block | Turn)[] = [];
  let run: Block[] = [];
  let activity: TurnActivity | undefined;
  const flush = (live: boolean) => {
    const streaming = live && draft ? { kind: "text" as const, text: draft } : undefined;
    if (run.length === 0 && !streaming) return;
    const last = run.at(-1);
    const answer = streaming ?? (!live && last?.kind === "text" ? last : undefined);
    out.push({ kind: "turn", work: answer && !streaming ? run.slice(0, -1) : run, answer, live, activity });
    run = [];
  };
  for (const b of blocks) {
    if (b.kind === "text" || b.kind === "tool") run.push(b);
    else {
      flush(false);
      out.push(b);
      if (b.kind === "user" || b.kind === "report") activity = b.activity;
    }
  }
  flush(busy);
  return out;
}

// Follow output while reading the latest messages; leave older messages in place.
export function Transcript({ beeId, blocks, busy, draft, empty, providers = [], sessionModel, onRewind, onEdit }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const follower = useRef<ReturnType<typeof observeTranscriptScroll> | null>(null);
  const [newActivity, setNewActivity] = useState(false);

  function jumpToLatest() {
    follower.current?.jumpToLatest();
  }

  // Streaming text, images and the composer can change height without a new block.
  useLayoutEffect(() => {
    if (!viewport.current || !content.current) return;
    const scroll = observeTranscriptScroll(viewport.current, content.current, () => setNewActivity(false));
    follower.current = scroll;
    return () => {
      scroll.disconnect();
      follower.current = null;
    };
  }, [blocks.length === 0]);

  // ChatPane slices a new blocks array on every render, so watch the last block
  // instead. Re-renders with no new content (like window focus) change nothing.
  useLayoutEffect(() => {
    if (follower.current?.following) jumpToLatest();
    else if (follower.current) setNewActivity(true);
  }, [blocks.length, blocks.at(-1), busy, draft]);

  // The attention inbox opened this session: show the start of the latest
  // turn, or the bottom when a permission prompt waits there.
  useEffect(() => {
    if (!beeId) return;
    function show(event: Event) {
      const { detail } = event as CustomEvent<ShowTurn>;
      if (detail.beeId !== beeId) return;
      const turn = detail.to === "turn" ? [...(viewport.current?.querySelectorAll("[data-minimap]") ?? [])].at(-1) : undefined;
      if (turn) turn.scrollIntoView({ block: "start" });
      else jumpToLatest();
    }
    window.addEventListener(SHOW_TURN_EVENT, show);
    return () => window.removeEventListener(SHOW_TURN_EVENT, show);
  }, [beeId]);

  const items = toTurns(blocks, busy, draft);
  const userIndex = new Map<Block | Turn, number>();
  const labels: string[] = [];
  for (const item of items) {
    if (item.kind !== "user") continue;
    userIndex.set(item, labels.length);
    labels.push(item.text.trim().split("\n")[0] || (item.images?.length ? "Image" : "Message"));
  }

  if (blocks.length === 0) {
    return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5"><div className="mx-auto my-auto flex w-full shrink-0 justify-center">{empty}</div></div>;
  }

  return (
    <div className="@container relative flex min-h-0 flex-1 flex-col">
      <div
        ref={viewport}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none]"
      >
        <div ref={content} className="hive-chat-column space-y-5 py-5 text-sm leading-relaxed">
          {items.map((item, i) =>
            item.kind === "turn" ? (
              <div key={i} className="space-y-2">
                {item.work.length > 0 && <Thinking work={item.work} live={item.live} activity={item.activity} model={item.activity ? modelName(providers, item.activity.provider, item.activity.model) : sessionModel} />}
                {item.answer && (
                  <div className="group space-y-1">
                    <BlockRow block={item.answer} />
                    {!item.live && <MessageActions block={item.answer} />}
                  </div>
                )}
              </div>
            ) : item.kind === "user" ? (
              <UserMessage
                key={i}
                block={item}
                index={userIndex.get(item)!}
                onRewind={!busy && onRewind ? () => onRewind(item) : undefined}
                onEdit={!busy && onEdit ? (text) => onEdit(item, text) : undefined}
              />
            ) : (
              <BlockRow key={i} block={item} />
            ),
          )}
        </div>
      </div>
      <ChatMinimap viewport={viewport} labels={labels} />
      <div data-visible={newActivity} aria-hidden={!newActivity} className="hive-new-activity pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <Button variant="outline" size="sm" rounded disabled={!newActivity} tabIndex={newActivity ? 0 : -1} onClick={jumpToLatest} className={cn(newActivity ? "pointer-events-auto" : "pointer-events-none", "bg-popover text-xs shadow-md")}>
            New activity <ArrowDown aria-hidden className="size-3.5" />
          </Button>
      </div>
    </div>
  );
}

type UserProps = {
  block: UserBlock;
  index: number; // its place among the user's messages, for the minimap
  onRewind?: () => Promise<void>;
  onEdit?: (text: string) => Promise<void>;
};

// One of the user's messages. Edit turns the bubble into a text box; sending
// it rewinds to this message and sends the new text in its place.
function UserMessage({ block, index, onRewind, onEdit }: UserProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    if (!onEdit || editing === null || !editing.trim()) return;
    setSending(true);
    setError("");
    try {
      await onEdit(editing);
      setEditing(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (editing === null)
    return (
      <div data-minimap={index} className="group scroll-mt-6 space-y-1">
        <BlockRow block={block} />
        <MessageActions block={block} onRewind={onRewind} onEdit={onEdit && (() => setEditing(block.text))} />
      </div>
    );
  return (
    <div data-minimap={index} className="ml-auto w-full max-w-[80%] scroll-mt-6 space-y-2 rounded-2xl rounded-br-sm bg-bubble px-3.5 py-2.5">
      <textarea
        autoFocus
        aria-label="Edit message"
        value={editing}
        disabled={sending}
        rows={Math.min(12, editing.split("\n").length + 1)}
        onChange={(e) => setEditing(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(null);
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void send();
          }
        }}
        className="block w-full resize-none bg-transparent outline-none"
      />
      <div className="flex items-center justify-end gap-1">
        {error ? (
          <span role="alert" className="mr-auto text-xs text-destructive">{error}</span>
        ) : (
          <span className="mr-auto text-xs text-muted-foreground">Everything after this message is removed. Changed files stay.</span>
        )}
        <Button type="button" variant="ghost" size="xs" className="h-7 px-2.5" disabled={sending} onClick={() => setEditing(null)}>
          Cancel
        </Button>
        <Button type="button" size="xs" className="h-7 px-2.5" disabled={sending || !editing.trim()} onClick={() => void send()}>
          {sending ? "Sending…" : "Send"}
        </Button>
      </div>
    </div>
  );
}

type ActionsProps = {
  block: UserBlock | Extract<Block, { kind: "text" }>;
  onRewind?: () => Promise<void>;
  onEdit?: () => void;
};

// Copy, and for the user's own messages Edit and Rewind, shown when hovering
// a message. Rewind asks for a second click, since it removes everything after
// the message and puts it back in the composer.
function MessageActions({ block, onRewind, onEdit }: ActionsProps) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className={`flex items-center gap-0.5 ${block.kind === "user" ? "justify-end" : ""}`}>
      <div className={`flex items-center gap-0.5 ${confirming || error ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
        <Button
          type="button"
          variant="quiet"
          size="xs"
          className="px-1.5"
          aria-label="Copy message"
          title="Copy"
          onClick={() => navigator.clipboard.writeText(block.text).then(() => setCopied(true))}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </Button>
        {onEdit && (
          <Button type="button" variant="quiet" size="xs" className="px-1.5" aria-label="Edit message" title="Edit and send again" onClick={onEdit}>
            <Pencil className="size-3.5" />
          </Button>
        )}
        {onRewind && (
          <Button
            type="button"
            variant="quiet"
            size="xs"
            className={cn("px-1.5", confirming && "bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive")}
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
          </Button>
        )}
      </div>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
