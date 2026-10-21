import { useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Check, ListTodo, MessageSquare, Pencil, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/shared/utils";
import type { ConversationTodo, TodoChange } from "../../../shared/conversationTodos";

const action = "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40";

type Props = {
  sessionKey: string;
  items: ConversationTodo[];
  active: boolean;
  onChange: (change: TodoChange) => Promise<void>;
  onDiscuss: (text: string) => void;
};

// A conversation's topics stay available without taking space from its transcript or composer.
export function ConversationTodos({ sessionKey, items, active, onChange, onDiscuss }: Props) {
  const storageKey = `hive-discussion-open:${sessionKey}`;
  const [open, setOpen] = useState(() => localStorage.getItem(storageKey) === "true");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string>();
  const [editText, setEditText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const previousIds = useRef(new Set(items.map((item) => item.id)));
  const autoReveal = useRef(true);
  const completed = items.filter((item) => item.done).length;

  function toggle(next: boolean) {
    autoReveal.current = false;
    setOpen(next);
    localStorage.setItem(storageKey, String(next));
  }
  useEffect(() => {
    // New topics added by the agent reveal the list; checking an item doesn't reopen it.
    if (items.some((item) => !previousIds.current.has(item.id))) {
      autoReveal.current = true;
      setOpen(true);
      localStorage.setItem(storageKey, "true");
    }
    previousIds.current = new Set(items.map((item) => item.id));
  }, [items]);

  async function update(change: TodoChange) {
    if (pending) return;
    setPending(true);
    try {
      await onChange(change);
      if (change.action === "add") setText("");
      if (change.action === "edit" || change.action === "remove") setEditing(undefined);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setPending(false); }
  }

  return <Popover.Root open={active && open} onOpenChange={toggle}>
    <Popover.Trigger asChild>
      <button type="button" aria-label="Open conversation to-dos" title="Discussion topics and reminders" className="absolute right-4 top-3 z-20 inline-flex h-8 items-center gap-2 rounded-lg border border-border/70 bg-background/95 px-2.5 text-xs text-muted-foreground shadow-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ListTodo aria-hidden="true" className="size-4" />
        <span>To-dos</span>
        {!!items.length && <span className="tabular-nums" aria-live="polite">{completed}/{items.length}</span>}
      </button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content align="end" sideOffset={8} collisionPadding={12} onOpenAutoFocus={(event) => { if (autoReveal.current) event.preventDefault(); }} className="z-40 flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[22rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-border/70 bg-popover text-popover-foreground shadow-xl outline-none">
        <header className="flex shrink-0 items-center gap-3 px-5 pb-2 pt-4">
          <ListTodo aria-hidden="true" className="size-4 text-muted-foreground" />
          <Popover.Title className="flex-1 text-sm font-medium">To-dos</Popover.Title>
          <span className="text-xs tabular-nums text-muted-foreground">{completed}/{items.length}</span>
          <Popover.Close aria-label="Close to-dos" className={action}><X aria-hidden="true" className="size-4" /></Popover.Close>
        </header>
        <Popover.Description className="shrink-0 px-5 pb-3 text-xs leading-5 text-muted-foreground">Topics to keep handy in this conversation.</Popover.Description>
        {error && <p role="alert" className="shrink-0 px-5 pb-3 text-xs text-destructive">{error.includes("no handler") ? "Restart Hive to connect conversation to-dos." : error}</p>}
        <ul aria-label="Discussion topics" className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-3">
          {!items.length && <li className="px-1 py-4 text-sm leading-6 text-muted-foreground">Add a topic below to keep it handy while you talk.</li>}
          {items.map((item) => <li key={item.id} className="group flex items-start gap-1 rounded-lg px-1 py-2 hover:bg-muted/30">
            <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-sm leading-6">
              <span className="relative flex size-6 shrink-0 items-center justify-center">
                <input type="checkbox" aria-label={`Mark ${item.text} ${item.done ? "unfinished" : "done"}`} checked={item.done} disabled={pending} onChange={(event) => void update({ action: "check", id: item.id, done: event.target.checked })} className="peer absolute size-[18px] cursor-pointer appearance-none rounded-full border-[1.5px] border-dashed border-muted-foreground checked:border-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40" />
                <Check aria-hidden="true" className="pointer-events-none size-3 text-muted-foreground opacity-0 peer-checked:opacity-100" />
              </span>
              <span className={cn("min-w-0 [overflow-wrap:anywhere]", item.done && "text-muted-foreground line-through")}>{item.text}</span>
            </label>
            <div className="flex shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button type="button" aria-label={`Discuss: ${item.text}`} title="Discuss topic" className={action} onClick={() => { onDiscuss(item.text); toggle(false); }}><MessageSquare aria-hidden="true" className="size-3.5" /></button>
              <button type="button" aria-label={`Edit: ${item.text}`} title="Edit topic" disabled={pending} className={action} onClick={() => { setEditing(item.id); setEditText(item.text); }}><Pencil aria-hidden="true" className="size-3.5" /></button>
            </div>
          </li>)}
        </ul>
        {editing && <form className="flex shrink-0 items-center gap-1 border-t border-border/50 px-4 py-2" onSubmit={(event) => { event.preventDefault(); void update({ action: "edit", id: editing, text: editText }); }}>
          <input autoFocus aria-label="Edit topic" value={editText} maxLength={2000} onChange={(event) => setEditText(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="submit" aria-label="Save topic" disabled={pending || !editText.trim()} className={action}><Check className="size-4" /></button>
          <button type="button" aria-label="Delete topic" disabled={pending} className={action} onClick={() => void update({ action: "remove", id: editing })}><Trash2 className="size-3.5" /></button>
          <button type="button" aria-label="Cancel editing" className={action} onClick={() => setEditing(undefined)}><X className="size-4" /></button>
        </form>}
        <form className="flex shrink-0 items-center gap-2 border-t border-border/50 px-5 py-3" onSubmit={(event) => { event.preventDefault(); if (text.trim()) void update({ action: "add", text }); }}>
          <input aria-label="New discussion topic" placeholder="Add a topic…" value={text} maxLength={2000} onChange={(event) => setText(event.target.value)} disabled={pending} className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40" />
          <button type="submit" aria-label="Add topic" disabled={pending || !text.trim()} className={action}><Plus aria-hidden="true" className="size-4" /></button>
        </form>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
