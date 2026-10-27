import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Bookmark, Check, Circle, Gauge, MessageSquare, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { cn } from "@/shared/utils";
import { Button } from "@/shared/ui/button";
import type { Bee } from "@shared/bee";
import type { ConversationTodo, TodoChange } from "@shared/conversationTodos";
import { ContextControl } from "./composer/ContextControl";
import { SessionLearnings } from "./SessionLearnings";
import { contextMeter } from "./contextMeter";

type Panel = "context" | "reminders" | "learnings";
type Props = {
  sessionKey: string;
  bee?: Bee;
  items: ConversationTodo[];
  active: boolean;
  onChange: (change: TodoChange) => Promise<void>;
  onDiscuss: (text: string) => void;
};

// One session-owned card, with personal reminders distinct from the agent's plan.
// Form state lives outside the popover so closing or switching views keeps it.
export function SessionTools({ sessionKey, bee, items, active, onChange, onDiscuss }: Props) {
  const storageKey = `hive-session-panel:${sessionKey}`;
  const [panel, setPanel] = useState<Panel | null>(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved === "context" || saved === "reminders" || saved === "learnings") return saved;
    return localStorage.getItem(`hive-discussion-open:${sessionKey}`) === "true" ? "reminders" : null;
  });
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string>();
  const [editText, setEditText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const previousIds = useRef(new Set(items.map((item) => item.id)));
  const autoReveal = useRef(true);
  const anchor = useRef<HTMLDivElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const cardId = useId();
  const reminders = items.filter((item) => !item.done);
  const discussed = items.filter((item) => item.done);
  const meter = contextMeter(bee?.context);

  const choose = useCallback((next: Panel | null) => {
    setPanel(next);
    if (next) localStorage.setItem(storageKey, next);
    else localStorage.removeItem(storageKey);
    localStorage.removeItem(`hive-discussion-open:${sessionKey}`);
  }, [storageKey, sessionKey]);

  useEffect(() => {
    if (items.some((item) => !previousIds.current.has(item.id))) {
      autoReveal.current = true;
      choose("reminders");
    }
    previousIds.current = new Set(items.map((item) => item.id));
  }, [items, choose]);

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

  function row(item: ConversationTodo) {
    return <li key={item.id} className="group rounded-xl bg-muted/25 px-3 py-2.5">
      <div className="flex items-start gap-2">
        <Button variant="quiet" size="icon-sm" disabled={pending} aria-label={`Mark ${item.text} ${item.done ? "to revisit" : "discussed"}`} aria-pressed={item.done} className="mt-0.5 shrink-0 text-muted-foreground" onClick={() => void update({ action: "check", id: item.id, done: !item.done })}>
          {item.done ? <Check className="size-3.5" /> : <Circle className="size-3.5" />}
        </Button>
        <p className={cn("min-w-0 flex-1 whitespace-pre-wrap py-0.5 text-[13px] leading-6 [overflow-wrap:anywhere]", item.done && "text-muted-foreground")}>{item.text}</p>
        <Button variant="quiet" size="icon-sm" disabled={pending} aria-label={`Edit reminder: ${item.text}`} title="Edit reminder" className="shrink-0 text-muted-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" onClick={() => { setEditing(item.id); setEditText(item.text); }}><Pencil className="size-3.5" /></Button>
      </div>
      {!item.done && <button type="button" className="ml-9 mt-1 inline-flex items-center gap-1.5 rounded px-1 py-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={() => { onDiscuss(item.text); choose(null); }}><MessageSquare className="size-3" />Revisit with AI</button>}
    </li>;
  }

  const controls = [
    { id: "context" as const, label: "Context", icon: Gauge, count: meter ? `${meter.percent}%` : undefined },
    { id: "reminders" as const, label: "Reminders", icon: Bookmark, count: reminders.length ? String(reminders.length) : undefined },
    { id: "learnings" as const, label: "Learnings", icon: Sparkles, count: undefined },
  ];

  return <Popover.Root open={active && panel !== null} onOpenChange={(open) => { if (!open) choose(null); }}>
    <div className="flex h-10 shrink-0 items-center justify-end px-3">
      <Popover.Anchor asChild>
        <div ref={anchor} role="group" aria-label="Session details" className="flex max-w-full items-center gap-0.5 rounded-lg bg-muted/35 p-0.5">
          {controls.map(({ id, label, icon: Icon, count }) => <Button key={id} type="button" variant="quiet" size="sm" aria-label={`Show ${label.toLowerCase()}`} title={label} aria-expanded={active && panel === id} aria-controls={active && panel !== null ? cardId : undefined} aria-haspopup="dialog" className={cn("h-7 gap-1.5 px-2 text-xs font-normal text-muted-foreground", panel === id && "bg-card text-foreground shadow-sm")} onClick={(event) => {
            lastTrigger.current = event.currentTarget;
            autoReveal.current = false;
            choose(panel === id ? null : id);
          }}>
            <Icon aria-hidden="true" className="size-3.5" /><span className="hidden min-[560px]:inline">{label}</span>{count && <span className="text-[10px] tabular-nums">{count}</span>}
          </Button>)}
        </div>
      </Popover.Anchor>
    </div>
    <Popover.Portal>
      <Popover.Content id={cardId} align="end" sideOffset={8} collisionPadding={12} onInteractOutside={(event) => { if (anchor.current?.contains(event.target as Node)) event.preventDefault(); }} onOpenAutoFocus={(event) => { if (autoReveal.current) event.preventDefault(); }} onCloseAutoFocus={(event) => { event.preventDefault(); if (active && !autoReveal.current) lastTrigger.current?.focus(); }} className="hive-session-card z-40 flex max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[25rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-xl outline-none">
        <header className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2">
          <Popover.Title className="min-w-0 flex-1 text-[13px] font-medium">{panel === "context" ? "Context window" : panel === "learnings" ? "Session learnings" : "Keep in mind"}</Popover.Title>
          {panel === "context" && bee && <span className="max-w-[50%] truncate rounded-md bg-muted/60 px-2 py-1 font-mono text-[10px] text-muted-foreground" title={bee.model}>{bee.model}</span>}
          <Popover.Close asChild><Button variant="quiet" size="icon-sm" aria-label="Close session details" className="shrink-0 text-muted-foreground"><X className="size-3.5" /></Button></Popover.Close>
        </header>
        <Popover.Description className={panel === "reminders" ? "shrink-0 px-4 pb-4 text-xs leading-5 text-muted-foreground" : "sr-only"}>{panel === "context" ? "Current provider context usage and compaction." : panel === "learnings" ? "Reusable knowledge learned from this session." : "Ideas and suggestions to revisit in this conversation."}</Popover.Description>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {panel === "context" && (bee ? <ContextControl key={`${bee.id}:${bee.provider}`} bee={bee} /> : <p className="px-4 pb-5 text-sm leading-6 text-muted-foreground">Start a conversation to see its context usage here.</p>)}
          {panel === "learnings" && <SessionLearnings beeId={bee?.id} />}
          {panel === "reminders" && <>
            {error && <p role="alert" className="px-4 pb-3 text-xs text-destructive">{error.includes("no handler") ? "Restart Hive to connect conversation reminders." : error}</p>}
            <div className="px-3 pb-3">
              {!items.length && <div className="rounded-xl bg-muted/25 px-5 py-6 text-center">
                <Bookmark aria-hidden="true" className="mx-auto mb-3 size-5 text-muted-foreground" />
                <p className="text-sm font-medium">Keep a thought for later</p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">Save a suggestion below, or ask the AI to add something you want to come back to.</p>
              </div>}
              {!!reminders.length && <><p className="px-1 pb-2 text-[10px] font-medium tracking-wide text-muted-foreground">TO REVISIT · {reminders.length}</p><ul aria-label="Reminders to revisit" className="space-y-2">{reminders.map(row)}</ul></>}
              {!!discussed.length && <details className="mt-3 rounded-lg px-1 text-xs text-muted-foreground"><summary className="cursor-pointer py-2">Discussed · {discussed.length}</summary><ul aria-label="Discussed reminders" className="mt-2 space-y-2">{discussed.map(row)}</ul></details>}
            </div>
          </>}
        </div>
        {panel === "reminders" && <div className="hive-session-tray shrink-0 px-3 py-3">
          {editing ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void update({ action: "edit", id: editing, text: editText }); }}>
            <textarea autoFocus aria-label="Edit reminder" value={editText} rows={3} maxLength={2000} onChange={(event) => setEditText(event.target.value)} className="w-full resize-y rounded-lg bg-background/70 p-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <div className="flex items-center gap-1"><Button variant="quiet" size="icon-sm" type="button" aria-label="Delete reminder" disabled={pending} onClick={() => void update({ action: "remove", id: editing })}><Trash2 className="size-3.5" /></Button><div className="flex-1" /><Button variant="quiet" size="xs" type="button" onClick={() => setEditing(undefined)}>Cancel</Button><Button variant="muted" size="xs" type="submit" disabled={pending || !editText.trim()}>Save</Button></div>
          </form> : <form className="flex items-center gap-2 rounded-xl bg-background/70 p-1.5" onSubmit={(event) => { event.preventDefault(); if (text.trim()) void update({ action: "add", text }); }}>
            <input aria-label="New conversation reminder" placeholder="Something to come back to…" value={text} maxLength={2000} onChange={(event) => setText(event.target.value)} disabled={pending} className="h-8 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40" />
            <Button variant="muted" size="icon-sm" type="submit" aria-label="Save reminder" disabled={pending || !text.trim()}><Plus className="size-4" /></Button>
          </form>}
        </div>}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
