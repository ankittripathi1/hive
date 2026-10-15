import { TASK_DRAG_TYPE, expandTaskRefs, insertTaskTitle, parseTaskAttachment, taskRanges, type TaskAttachment } from "@/features/tasks/taskAttachment";
import { mergeCommands } from "../../../shared/commands";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowUp,
  Box,
  Brain,
  ChartNoAxesColumn,
  CircleHelp,
  Copy,
  Eraser,
  FileDiff,
  FilePlus,
  Gauge,
  GitFork,
  History,
  LogOut,
  Mic,
  Pencil,
  Plug,
  Plus,
  SearchCheck,
  ShieldCheck,
  Shrink,
  Sparkles,
  Square,
  SquarePen,
  SquareSlash,
  Target,
  Webhook,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { MatrixOrb } from "@/shared/ui/matrix-orb";
import { cn } from "@/shared/utils";
import type { ImageUpload, ProviderId, SlashCommand } from "../../../shared/bee";
import { insertSlash, replaceSlashToken, slashTokenAt } from "./slash";
import { ZoomableImage } from "./ImageLightbox";
import { openDictationSettings, useComposerDictation } from "@/features/dictation/useDictation";
import { rpc } from "@/rpc";

type Props = {
  placeholder: string;
  active?: boolean; // the composer on screen; dictation goes here
  welcome?: boolean; // the new-session composer sits inside the welcome layout
  disabled?: boolean; // preserve drafts while context is compacting
  busy: boolean; // the bee is working: show Stop, and sending steers it
  onSubmit: (text: string, images: ImageUpload[]) => void | Promise<void>;
  draft?: { text: string; images: ImageUpload[] }; // replaces the box's content when it changes, like after a rewind
  suggestion?: { text: string }; // adds a starting prompt without discarding a draft or attachments
  onStop: () => void;
  children?: React.ReactNode; // pickers shown on the left of the footer
  trailing?: React.ReactNode; // shown on the right, just before Send (the model picker)
  commandProvider: ProviderId;
  commandMenuRequest?: number;
  loadCommands: () => Promise<SlashCommand[]>;
};

// The image types the engines accept. Bun checks again before saving.
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

// An image waiting in the composer, with a data URL for its thumbnail.
type Pending = ImageUpload & { preview: string };

// The message box at the bottom of a chat. Enter sends, Shift+Enter adds a
// line. It grows with the text up to a limit. Images can be pasted, dropped
// on it, or picked with the paperclip; they show as thumbnails until sent.
// A task dragged from the task list goes in at the caret as its highlighted
// title. On send, the title is swapped for the task's file path or issue URL.
// The footer holds attach and pickers on the left, and the trailing picker
// plus Send (or Stop) on the right. Typing "/" at the start of a word opens
// the command menu above, for the word under the caret. The mic button and
// the dictation key type speech in at the caret, with unsure words in grey.
// While dictating, the mic button shows an orb that reacts to your voice.
export function Composer({
  placeholder,
  active = true,
  welcome = false,
  busy,
  disabled,
  onSubmit,
  draft,
  suggestion,
  onStop,
  children,
  trailing,
  commandProvider,
  commandMenuRequest,
  loadCommands,
}: Props) {
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState(0); // the caret, so the slash menu follows it
  const nextCursor = useRef<number | null>(null); // where to put the caret after a text change
  const [tasks, setTasks] = useState<TaskAttachment[]>([]);
  const [images, setImages] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [commands, setCommands] = useState<SlashCommand[]>([]);
  const [loadingCommands, setLoadingCommands] = useState(false);
  const [commandError, setCommandError] = useState("");
  const [selected, setSelected] = useState(0);
  const [skillsOnly, setSkillsOnly] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const listId = useId();
  const mirror = useRef<HTMLDivElement | null>(null);
  const dictation = useComposerDictation({
    active,
    text,
    setText,
    box,
    placeCaret: (at) => (nextCursor.current = at),
  });
  const dictating = dictation.phase !== "idle";
  const taskTitles = taskRanges(text, tasks);
  // Spans the overlay styles: task titles, then dictated words that don't overlap one.
  const volatile = dictation.volatile;
  const marks = [
    ...taskTitles.map((r) => ({ from: r.from, to: r.to, className: "rounded-sm bg-primary/15 text-primary" })),
    ...(volatile && !taskTitles.some((r) => volatile.from < r.to && volatile.to > r.from)
      ? [{ from: volatile.from, to: volatile.to, className: "text-muted-foreground" }]
      : []),
  ].sort((a, b) => a.from - b.from);
  // Forget tasks whose title was edited out of the text.
  useEffect(() => {
    if (taskTitles.length !== tasks.length) setTasks(taskTitles.map((r) => r.task));
  }, [text]);
  const token = slashTokenAt(text, cursor);
  const query = token?.query;
  const commandOpen = !!token && !dismissed;
  // Hive and the providers only run commands at the start of a message. Later
  // in the text, only skills make sense, as a hint the agent reads.
  const midText = !!token && text.slice(0, token.start).trim() !== "";
  const suggestions = mergeCommands(commandProvider, commands).filter((c) => (!skillsOnly && !midText) || c.kind === "skill").filter((c) =>
    c.name.toLowerCase().includes((query ?? "").toLowerCase()) || c.aliases?.some((a) => a.includes(query ?? "")),
  );
  useEffect(() => {
    if (!draft) return;
    setText(draft.text);
    setTasks([]);
    setImages(draft.images.map((img) => ({ ...img, preview: `data:${img.mediaType};base64,${img.data}` })));
    box.current?.focus();
  }, [draft]);
  useEffect(() => {
    if (!suggestion) return;
    setText((current) => current ? `${current}\n\n${suggestion.text}` : suggestion.text);
    box.current?.focus();
  }, [suggestion]);
  useEffect(() => {
    if (!commandMenuRequest) return;
    const next = insertSlash(text, box.current?.selectionStart ?? text.length);
    nextCursor.current = next.cursor;
    setText(next.text);
    setSkillsOnly(commandProvider === "codex");
    setDismissed(false);
    box.current?.focus();
  }, [commandMenuRequest]);

  useEffect(() => {
    if (!commandOpen) return;
    let cancelled = false;
    setLoadingCommands(true);
    setCommandError("");
    loadCommands()
      .then((items) => {
        if (!cancelled) setCommands(items);
      })
      .catch(() => {
        if (!cancelled)
          setCommandError("Couldn't load commands. Close and reopen the menu to retry.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCommands(false);
      });
    return () => {
      cancelled = true;
    };
  }, [commandOpen, loadCommands]);

  useEffect(() => {
    setCommands([]);
    setSkillsOnly(false);
    setDismissed(false);
  }, [loadCommands]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  // Moving the caret to another slash word opens the menu again after Escape.
  useEffect(() => {
    setDismissed(false);
  }, [token?.start]);

  useEffect(() => {
    if (commandOpen)
      document.getElementById(`${listId}-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [commandOpen, selected, listId]);

  // Typing while nothing editable has focus sends the keys to this composer,
  // and Escape leaves it. An input method's first key arrives as "Process"
  // and is skipped, so IME users type their first character again.
  useEffect(() => {
    if (!active) return;
    function redirect(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === "Escape") {
        if (document.activeElement === box.current) box.current?.blur();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1) return;
      const target = document.activeElement as HTMLElement | null;
      if (target?.isContentEditable) return;
      if (target?.closest("input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']")) return;
      box.current?.focus();
    }
    window.addEventListener("keydown", redirect);
    return () => window.removeEventListener("keydown", redirect);
  }, [active]);

  function choose(command: SlashCommand) {
    if (!token) return;
    const next = replaceSlashToken(text, token, command.name);
    nextCursor.current = next.cursor;
    setText(next.text);
    setSkillsOnly(false);
    setDismissed(true);
    box.current?.focus();
  }

  // Fit the height to the text, between one line and about 12 lines. Also
  // place the caret after a command is picked, and read where it ended up.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
    if (nextCursor.current !== null) el.setSelectionRange(nextCursor.current, nextCursor.current);
    nextCursor.current = null;
    setCursor(el.selectionStart);
  }, [text]);

  // Reads image files into the pending list. Other files are ignored.
  async function addFiles(files: Iterable<File>) {
    const read = [...files].filter((f) => IMAGE_TYPES.includes(f.type)).map(readImage);
    const added = await Promise.all(read);
    setImages((prev) => [...prev, ...added]);
  }

  async function send() {
    if (disabled || submitting) return;
    // A live dictation stops first, so its last words go out with the message.
    const message = await dictation.finish();
    if (!message.trim() && images.length === 0) return;
    setSubmitting(true);
    setError("");
    try {
      await onSubmit(
        expandTaskRefs(message, tasks),
        images.map(({ preview: _preview, ...upload }) => upload),
      );
      setText((current) => (current === message ? "" : current));
      setImages((current) => current.filter((image) => !images.includes(image)));
      setTasks((current) => current.filter((task) => !tasks.includes(task)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={cn("relative shrink-0", welcome ? "hive-welcome-composer mx-auto w-full" : "hive-chat-column pt-2 pb-3")}>
      {commandOpen && (
        <div className="absolute inset-x-0 bottom-full z-30 mb-2 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg">
          <div
            id={listId}
            role="listbox"
            aria-label={skillsOnly ? "Skills" : "Slash commands"}
            className="max-h-80 overscroll-contain overflow-y-auto p-1.5"
          >
            {suggestions.map((command, index) => {
              const Icon = commandIcon(command);
              return (
                <button
                  key={command.name}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === selected}
                  tabIndex={-1}
                  title={command.argumentHint ? `/${command.name} ${command.argumentHint}` : undefined}
                  className={cn(
                    "flex h-8 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm hover:bg-muted/60",
                    index === selected && "bg-muted",
                  )}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => choose(command)}
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="shrink-0 font-medium">/{command.name}</span>
                  <span className="min-w-0 truncate text-muted-foreground">{command.description}</span>
                </button>
              );
            })}
            {!suggestions.length && (
              <p className="px-2.5 py-1.5 text-sm text-muted-foreground">No matching commands.</p>
            )}
          </div>
          {(loadingCommands || commandError) && (
            <p role="status" className="border-t px-3 py-2 text-xs text-muted-foreground">
              {loadingCommands ? "Loading provider commands…" : commandError}
            </p>
          )}
        </div>
      )}
      <div
        className={cn(
          "hive-composer rounded-lg border border-border/70 bg-card",
          dragging && "border-primary/60 bg-primary/5",
        )}
        onDragOver={(e) => {
          if (disabled || !(e.dataTransfer.types.includes(TASK_DRAG_TYPE) || e.dataTransfer.types.includes("Files"))) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false);
        }}
        onDrop={(e) => {
          const isTask = e.dataTransfer.types.includes(TASK_DRAG_TYPE);
          if (!isTask && !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(false);
          if (disabled) return;
          if (isTask) {
            const task = parseTaskAttachment(e.dataTransfer.getData(TASK_DRAG_TYPE));
            if (!task) { setError("Couldn't attach that task. Try dragging it again."); return; }
            setError("");
            // Already in the text: don't add it twice.
            if (taskTitles.some((r) => r.task.key === task.key)) { box.current?.focus(); return; }
            const next = insertTaskTitle(text, box.current?.selectionStart ?? text.length, task.title);
            nextCursor.current = next.cursor;
            setText(next.text);
            setTasks((current) => [...current.filter((item) => item.key !== task.key), task]);
            box.current?.focus();
          } else {
            void addFiles(e.dataTransfer.files);
          }
        }}
      >
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {images.map((img, i) => (
              <div key={i} className="group relative">
                <ZoomableImage
                  src={img.preview}
                  alt={img.name}
                  className="size-16 rounded-md border object-cover"
                />
                <button
                  title="Remove"
                  aria-label={`Remove ${img.name}`}
                  className="absolute -top-1.5 -right-1.5 rounded-full border bg-card p-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="relative">
          <textarea
            aria-label="Message"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={commandOpen}
            aria-controls={commandOpen ? listId : undefined}
            aria-activedescendant={
              commandOpen && suggestions[selected] ? `${listId}-${selected}` : undefined
            }
            name="message"
            ref={box}
            rows={1}
            value={text}
            placeholder={placeholder}
            onChange={(e) => {
              setText(dictation.userChange(e.target.value, e.target.selectionStart));
              if (!e.target.value) setSkillsOnly(false);
              setDismissed(false);
              setError("");
            }}
            onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
            onScroll={(e) => mirror.current && (mirror.current.scrollTop = e.currentTarget.scrollTop)}
            onBlur={() => setDismissed(true)}
            onFocus={() => setDismissed(false)}
            onPaste={(e) => {
              // Only take over the paste when it holds images; text pastes as usual.
              const files = [...e.clipboardData.files].filter((f) => IMAGE_TYPES.includes(f.type));
              if (files.length === 0) return;
              e.preventDefault();
              addFiles(files);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              // Backspace or Delete next to a task title removes the whole title.
              const at = e.currentTarget.selectionStart;
              if ((e.key === "Backspace" || e.key === "Delete") && at === e.currentTarget.selectionEnd) {
                const hit = taskTitles.find((r) => e.key === "Backspace" ? r.from < at && at <= r.to : r.from <= at && at < r.to);
                if (hit) {
                  e.preventDefault();
                  nextCursor.current = hit.from;
                  setText(text.slice(0, hit.from) + text.slice(hit.to));
                  return;
                }
              }
              if (commandOpen) {
                if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions.length) {
                  e.preventDefault();
                  setSelected(
                    (current) =>
                      (current + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) %
                      suggestions.length,
                  );
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDismissed(true);
                  return;
                }
                if (
                  ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && !e.shiftKey)) &&
                  suggestions[selected]
                ) {
                  e.preventDefault();
                  choose(suggestions[selected]);
                  return;
                }
              }
              // isComposing: don't send while an input method is still building a word.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            // min-h: a hidden tab measures scrollHeight as 0; never collapse the box.
            className={cn(
              "block min-h-[2.625rem] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-sm outline-none placeholder:text-muted-foreground",
              marks.length > 0 && "text-transparent caret-foreground",
            )}
          />
          {/* A copy of the text drawn over the box. It highlights task titles, and
            draws dictated words that may still change in grey. */}
          {marks.length > 0 && (
            <div
              ref={(el) => {
                mirror.current = el;
                if (el && box.current) el.scrollTop = box.current.scrollTop;
              }}
              aria-hidden
              className="hive-composer-mirror pointer-events-none absolute inset-0 overflow-hidden px-4 pt-3.5 pb-2 text-sm break-words whitespace-pre-wrap"
            >
              {marks.map((mark, i) => (
                <span key={i}>
                  {text.slice(i ? marks[i - 1].to : 0, mark.from)}
                  <span className={mark.className}>{text.slice(mark.from, mark.to)}</span>
                </span>
              ))}
              {text.slice(marks[marks.length - 1].to)}
            </div>
          )}
        </div>
        <div className="hive-composer-footer flex flex-wrap items-center gap-2 px-3 pb-3">
          <Button
            size="icon-sm"
            variant="ghost"
            className="rounded-md text-muted-foreground"
            title="Attach images"
            aria-label="Attach images"
            onClick={() => picker.current?.click()}
          >
            <Plus />
          </Button>
          <input
            ref={picker}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = ""; // so picking the same file again still works
            }}
          />
          <div className="hive-composer-options flex min-w-0 flex-1 flex-wrap items-center gap-1">{children}</div>
          <div className="hive-composer-actions ml-auto flex min-w-0 max-w-full items-center gap-1">
            <div className="hive-composer-model flex min-w-0 items-center">{trailing}</div>
            {dictating && (
              <span role="status" className="px-1 text-xs text-muted-foreground">
                {DICTATION_LABELS[dictation.phase]}
              </span>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              className={cn("rounded-md text-muted-foreground", dictating && "bg-primary/10 hover:bg-primary/15")}
              title={dictating ? "Stop dictation" : "Dictate"}
              aria-label={dictating ? "Stop dictation" : "Dictate"}
              aria-pressed={dictating}
              onMouseDown={(e) => e.preventDefault()} // keep the caret where it is
              onClick={dictation.toggle}
            >
              {/* While dictating, the mic turns into an orb that moves with your voice. */}
              {dictating ? (
                <MatrixOrb
                  state={dictation.phase === "listening" ? "listening" : "thinking"}
                  level={Math.min(dictation.level * 2, 1)}
                  size={22}
                  dots={7}
                  className="text-primary"
                />
              ) : (
                <Mic />
              )}
            </Button>
            <Button
              size="icon-sm"
              variant={busy ? "muted" : "soft"}
              className="rounded-md"
              title={busy ? "Stop the current turn" : "Send"}
              aria-label={busy ? "Stop the current turn" : "Send"}
              disabled={!busy && (disabled || submitting || (!text.trim() && images.length === 0))}
              onClick={busy ? onStop : send}
            >
              {busy ? <Square className="fill-current" /> : <ArrowUp />}
            </Button>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 px-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {dictation.error && (
        <p role="alert" className="mt-2 flex items-center gap-2 px-2 text-xs text-destructive">
          {dictation.error === "model-missing"
            ? "The speech model for your dictation language isn't downloaded."
            : dictation.error === "mic-denied"
              ? "Hive may not use the microphone. Allow it in System Settings, then try again."
              : `Dictation stopped: ${dictation.error}`}
          {dictation.error === "model-missing" && (
            <Button size="xs" variant="outline" onClick={() => { dictation.clearError(); openDictationSettings(); }}>
              Open Settings
            </Button>
          )}
          {dictation.error === "mic-denied" && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => rpc.request.openExternal({ url: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone" })}
            >
              Open Privacy Settings
            </Button>
          )}
          <button className="ml-auto text-muted-foreground hover:text-foreground" aria-label="Dismiss" onClick={dictation.clearError}>
            <X className="size-3" />
          </button>
        </p>
      )}
    </div>
  );
}

// The status text next to the orb for each live dictation phase.
const DICTATION_LABELS: Record<string, string> = { starting: "Starting", listening: "Listening", stopping: "Finishing" };

// The icon shown next to a command in the slash menu.
const COMMAND_ICONS: Record<string, LucideIcon> = {
  clear: Eraser,
  new: SquarePen,
  compact: Shrink,
  model: Box,
  reasoning: Brain,
  permissions: ShieldCheck,
  status: Gauge,
  rename: Pencil,
  diff: FileDiff,
  skills: Sparkles,
  copy: Copy,
  fork: GitFork,
  resume: History,
  usage: ChartNoAxesColumn,
  archive: Archive,
  exit: LogOut,
  help: CircleHelp,
  goal: Target,
  review: SearchCheck,
  init: FilePlus,
  mcp: Plug,
  hooks: Webhook,
};

function commandIcon(command: SlashCommand): LucideIcon {
  if (command.kind === "skill") return Sparkles;
  return COMMAND_ICONS[command.name] ?? SquareSlash;
}

// Reads a file as base64 for sending, and as a data URL for its thumbnail.
function readImage(file: File): Promise<Pending> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const preview = reader.result as string;
      resolve({
        name: file.name || "pasted image",
        mediaType: file.type,
        data: preview.split(",")[1],
        preview,
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
