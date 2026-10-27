import {
  TASK_DRAG_TYPE,
  expandTaskRefs,
  insertTaskTitle,
  parseTaskAttachment,
  taskRanges,
  type TaskAttachment,
} from "@/features/tasks/taskAttachment";
import { mergeCommands } from "@shared/commands";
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
  FileText,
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
import type { ImageUpload, ProviderId, SlashCommand } from "@shared/bee";
import { insertSlash, replaceSlashToken, slashTokenAt } from "./slash";
import { ZoomableImage } from "@/features/chat/ImageLightbox";
import {
  openDictationSettings,
  useComposerDictation,
} from "@/features/dictation/useDictation";
import { rpc } from "@/rpc";
import { ComposerCommandMenuLayer } from "./ComposerCommandMenuLayer";
import { stepHistory } from "./promptHistory";
import { PromptEditor, type PromptEditorHandle } from "./editor/PromptEditor";

type Props = {
  placeholder: string;
  active?: boolean; // the composer on screen; dictation goes here
  welcome?: boolean; // the new-session composer sits inside the welcome layout
  disabled?: boolean; // preserve drafts while context is compacting
  busy: boolean; // the bee is working: show Stop, and sending steers it
  onSubmit: (text: string, images: ImageUpload[]) => void | Promise<void>;
  draft?: { text: string; images: ImageUpload[] }; // replaces the box's content when it changes, like after a rewind
  draftKey?: string; // where the typed text is saved, so it survives a restart
  suggestion?: { text: string }; // adds a starting prompt without discarding a draft or attachments
  onStop: () => void;
  children?: React.ReactNode; // permission, workspace and context controls
  trailing?: React.ReactNode; // model picker, shown first in the controls
  commandProvider: ProviderId;
  commandMenuRequest?: number;
  loadCommands: () => Promise<SlashCommand[]>;
  history?: string[]; // earlier user prompts in this session, oldest first, for ArrowUp
};

// The image types the engines accept as images. Other files go as paths.
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

// Pasted text this big goes in as .txt file instead of into the box.
const LONG_PASTE_BYTES = 32 * 1024;

// A file waiting in the composer. Images have a data URL for their thumbnail;
// other files have an empty preview and show as a name chip.
type Pending = ImageUpload & { preview: string };

// The message box at the bottom of a chat. The text box is a CodeMirror
// editor (editor/PromptEditor.tsx). Enter sends, Shift+Enter adds a
// line. It grows with the text up to a limit. Files can be pasted, dropped
// on it, or picked with the plus button. Images show as thumbnails and other
// files, like PDFs, as name chips until sent.
// A task dragged from the task list goes in at the caret as its highlighted
// title. On send, the title is swapped for the task's file path or issue URL.
// Controls scroll as one row when space is tight; attachment and Send stay pinned. Typing "/" at the start of a word opens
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
  draftKey,
  suggestion,
  onStop,
  children,
  trailing,
  commandProvider,
  commandMenuRequest,
  loadCommands,
  history = [],
}: Props) {
  const [text, setText] = useState(
    () => (draftKey && localStorage.getItem(draftKey)) || "",
  );
  const [cursor, setCursor] = useState(0); // the caret, so the slash menu follows it
  const nextCursor = useRef<number | null>(null); // where to put the caret after a text change
  const [tasks, setTasks] = useState<TaskAttachment[]>([]);
  const [images, setImages] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const editor = useRef<PromptEditorHandle>(null);
  const picker = useRef<HTMLInputElement>(null);
  const browsing = useRef<{ at: number; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [menuAnchor, setMenuAnchor] = useState<HTMLDivElement | null>(null);
  const [commands, setCommands] = useState<SlashCommand[]>([]);
  const [loadingCommands, setLoadingCommands] = useState(false);
  const [commandError, setCommandError] = useState("");
  const [selected, setSelected] = useState(0);
  const [skillsOnly, setSkillsOnly] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const listId = useId();
  const dictation = useComposerDictation({
    active,
    text,
    setText,
    selection: () => (editor.current?.hasFocus() ? editor.current.selection() : null),
    placeCaret: (at) => (nextCursor.current = at),
  });
  const dictating = dictation.phase !== "idle";
  const taskTitles = taskRanges(text, tasks);
  // Spans the editor styles: task titles, then dictated words that don't overlap one.
  const volatile = dictation.volatile;
  const marks = [
    ...taskTitles.map((r) => ({
      from: r.from,
      to: r.to,
      className: "rounded-sm bg-primary/15 text-primary",
    })),
    ...(volatile &&
    !taskTitles.some((r) => volatile.from < r.to && volatile.to > r.from)
      ? [
          {
            from: volatile.from,
            to: volatile.to,
            className: "text-muted-foreground",
          },
        ]
      : []),
  ].sort((a, b) => a.from - b.from);
  // Forget tasks whose title was edited out of the text.
  useEffect(() => {
    if (taskTitles.length !== tasks.length)
      setTasks(taskTitles.map((r) => r.task));
  }, [text]);
  const token = slashTokenAt(text, cursor);
  const query = token?.query;
  const commandOpen = !!token && !dismissed;
  // Hive and the providers only run commands at the start of a message. Later
  // in the text, only skills make sense, as a hint the agent reads.
  const midText = !!token && text.slice(0, token.start).trim() !== "";
  const suggestions = mergeCommands(commandProvider, commands)
    .filter((c) => (!skillsOnly && !midText) || c.kind === "skill")
    .filter(
      (c) =>
        c.name.toLowerCase().includes((query ?? "").toLowerCase()) ||
        c.aliases?.some((a) => a.includes(query ?? "")),
    );
  useEffect(() => {
    if (!draft) return;
    setText(draft.text);
    setTasks([]);
    setImages(
      draft.images.map((img) => ({
        ...img,
        preview: `data:${img.mediaType};base64,${img.data}`,
      })),
    );
    editor.current?.focus();
  }, [draft]);
  useEffect(() => {
    if (!suggestion) return;
    setText((current) =>
      current ? `${current}\n\n${suggestion.text}` : suggestion.text,
    );
    editor.current?.focus();
  }, [suggestion]);
  useEffect(() => {
    if (!commandMenuRequest) return;
    const next = insertSlash(text, editor.current?.selection().from ?? text.length);
    nextCursor.current = next.cursor;
    setText(next.text);
    setSkillsOnly(commandProvider === "codex");
    setDismissed(false);
    editor.current?.focus();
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
          setCommandError(
            "Couldn't load commands. Close and reopen the menu to retry.",
          );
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
      document
        .getElementById(`${listId}-${selected}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [commandOpen, selected, listId]);

  // Typing while nothing editable has focus sends the keys to this composer,
  // and Escape leaves it. An input method's first key arrives as "Process"
  // and is skipped, so IME users type their first character again.
  useEffect(() => {
    if (!active) return;
    function redirect(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === "Escape") {
        if (editor.current?.hasFocus()) editor.current.blur();
        return;
      }
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.key.length !== 1
      )
        return;
      const target = document.activeElement as HTMLElement | null;
      if (target?.isContentEditable) return;
      if (
        target?.closest(
          "input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']",
        )
      )
        return;
      editor.current?.focus();
    }
    window.addEventListener("keydown", redirect);
    return () => window.removeEventListener("keydown", redirect);
  }, [active]);

  useEffect(() => {
    if (!draftKey) return;
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  function choose(command: SlashCommand) {
    if (!token) return;
    const next = replaceSlashToken(text, token, command.name);
    nextCursor.current = next.cursor;
    setText(next.text);
    setSkillsOnly(false);
    setDismissed(true);
    editor.current?.focus();
  }

  // Place the caret after the text changed from here, like a picked command
  // or a recalled prompt. The editor has the new text by now.
  useLayoutEffect(() => {
    if (nextCursor.current !== null) editor.current?.setCaret(nextCursor.current);
    nextCursor.current = null;
  }, [text]);

  // Keys the composer handles before the editor: deleting a whole task title,
  // the command menu, prompt history, and Enter to send. True means handled.
  function handleKey(e: KeyboardEvent): boolean {
    // Don't act while an input method is still building a word.
    if (e.isComposing) return false;
    const { from, to } = editor.current?.selection() ?? { from: 0, to: 0 };
    // Backspace or Delete next to a task title removes the whole title.
    if ((e.key === "Backspace" || e.key === "Delete") && from === to) {
      const hit = taskTitles.find((r) =>
        e.key === "Backspace" ? r.from < from && from <= r.to : r.from <= from && from < r.to,
      );
      if (hit) {
        nextCursor.current = hit.from;
        setText(text.slice(0, hit.from) + text.slice(hit.to));
        return true;
      }
    }
    if (commandOpen) {
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions.length) {
        const step = e.key === "ArrowDown" ? 1 : -1;
        setSelected((current) => (current + step + suggestions.length) % suggestions.length);
        return true;
      }
      if (e.key === "Escape") {
        setDismissed(true);
        return true;
      }
      if ((e.key === "Tab" || e.key === "Enter") && !e.shiftKey && suggestions[selected]) {
        choose(suggestions[selected]);
        return true;
      }
    }
    // ArrowUp in an empty box brings back earlier prompts. It only acts on
    // the first line shown (up) or the last (down), so moving through a long
    // message still works. Editing the recalled text ends browsing.
    const arrow = e.key === "ArrowUp" || e.key === "ArrowDown";
    if (arrow && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && images.length === 0) {
      const up = e.key === "ArrowUp";
      const at = browsing.current?.text === text ? browsing.current.at : null;
      if ((at !== null || text === "") && editor.current?.caretOnEdge(up ? "up" : "down")) {
        const step = stepHistory(history, at, up ? "up" : "down");
        if (step) {
          browsing.current = step.at === null ? null : { at: step.at, text: step.text };
          nextCursor.current = step.text.length;
          setText(step.text);
          setDismissed(true); // a recalled "/review" shouldn't open the menu
          return true;
        }
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      void send();
      return true;
    }
    return false;
  }

  // Files paste as attachments, and very long text as a .txt file, so the
  // agent reads only what it needs. Short text pastes as usual.
  function handlePaste(e: ClipboardEvent) {
    const data = e.clipboardData;
    if (!data) return;
    const files = [...data.files];
    const pasted = data.getData("text/plain");
    if (files.length === 0 && new Blob([pasted]).size >= LONG_PASTE_BYTES) {
      files.push(new File([pasted], "pasted-text.txt", { type: "text/plain" }));
    }
    if (files.length === 0) return;
    e.preventDefault();
    void addFiles(files);
  }

  // Reads picked, dropped or pasted files into the pending list.
  async function addFiles(files: Iterable<File>) {
    try {
      const added = await Promise.all([...files].map(readAttachment));
      setImages((prev) => [...prev, ...added]);
    } catch {
      setError("Couldn't read that file. Try attaching it again.");
    }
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
      setImages((current) =>
        current.filter((image) => !images.includes(image)),
      );
      setTasks((current) => current.filter((task) => !tasks.includes(task)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={cn(
        "relative shrink-0",
        welcome
          ? "hive-welcome-composer mx-auto w-full"
          : "hive-chat-column pt-2 pb-3",
      )}
    >
      {commandOpen && (
        <ComposerCommandMenuLayer anchor={menuAnchor}>
          <div className="flex min-h-0 flex-col overflow-hidden rounded-t-lg border border-b-0 border-border/70 bg-card text-card-foreground shadow-lg">
            <div
              id={listId}
              role="listbox"
              aria-label={skillsOnly ? "Skills" : "Slash commands"}
              className="max-h-72 min-h-0 overscroll-contain overflow-y-auto p-1.5"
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
                    title={
                      command.argumentHint
                        ? `/${command.name} ${command.argumentHint}`
                        : undefined
                    }
                    className={cn(
                      "flex h-8 w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-left text-xs",
                      index === selected && "bg-muted",
                    )}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setSelected(index)}
                    onClick={() => choose(command)}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="max-w-[45%] shrink-0 truncate font-medium">
                      /{command.name}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {command.description}
                    </span>
                  </button>
                );
              })}
              {!suggestions.length && (
                <p className="px-2.5 pt-1.5 pb-2 text-xs text-muted-foreground">
                  No matching commands
                </p>
              )}
            </div>
            {(loadingCommands || commandError) && (
              <p
                role="status"
                className="border-t px-3 py-2 text-xs text-muted-foreground"
              >
                {loadingCommands ? "Loading provider commands…" : commandError}
              </p>
            )}
          </div>
        </ComposerCommandMenuLayer>
      )}
      <div
        ref={setMenuAnchor}
        className={cn(
          "hive-composer rounded-lg border border-transparent bg-card",
          commandOpen && "rounded-t-none", // joins the command menu drawn on top
          dragging && "border-primary/60 bg-primary/5",
        )}
        onDragOver={(e) => {
          if (
            disabled ||
            !(
              e.dataTransfer.types.includes(TASK_DRAG_TYPE) ||
              e.dataTransfer.types.includes("Files")
            )
          )
            return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (
            !(e.relatedTarget instanceof Node) ||
            !e.currentTarget.contains(e.relatedTarget)
          )
            setDragging(false);
        }}
        onDrop={(e) => {
          const isTask = e.dataTransfer.types.includes(TASK_DRAG_TYPE);
          if (!isTask && !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(false);
          if (disabled) return;
          if (isTask) {
            const task = parseTaskAttachment(
              e.dataTransfer.getData(TASK_DRAG_TYPE),
            );
            if (!task) {
              setError("Couldn't attach that task. Try dragging it again.");
              return;
            }
            setError("");
            // Already in the text: don't add it twice.
            if (taskTitles.some((r) => r.task.key === task.key)) {
              editor.current?.focus();
              return;
            }
            const next = insertTaskTitle(
              text,
              editor.current?.selection().from ?? text.length,
              task.title,
            );
            nextCursor.current = next.cursor;
            setText(next.text);
            setTasks((current) => [
              ...current.filter((item) => item.key !== task.key),
              task,
            ]);
            editor.current?.focus();
          } else {
            void addFiles(e.dataTransfer.files);
          }
        }}
      >
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {images.map((img, i) => (
              <div key={i} className="group relative">
                {img.preview ? (
                  <ZoomableImage
                    src={img.preview}
                    alt={img.name}
                    className="size-16 rounded-md border object-cover"
                  />
                ) : (
                  <div
                    title={img.name}
                    className="flex h-16 max-w-48 items-center gap-2 rounded-md border bg-muted/40 px-3 text-xs"
                  >
                    <FileText
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 truncate">{img.name}</span>
                  </div>
                )}
                <button
                  title="Remove"
                  aria-label={`Remove ${img.name}`}
                  className="absolute -top-1.5 -right-1.5 rounded-full border bg-card p-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() =>
                    setImages((prev) => prev.filter((_, j) => j !== i))
                  }
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <PromptEditor
          ref={editor}
          value={text}
          placeholder={placeholder}
          marks={marks}
          attributes={{
            "aria-label": "Message",
            "aria-autocomplete": "list",
            "aria-expanded": String(commandOpen),
            ...(commandOpen ? { "aria-controls": listId } : {}),
            ...(commandOpen && suggestions[selected]
              ? { "aria-activedescendant": `${listId}-${selected}` }
              : {}),
          }}
          onChange={(value, caret) => {
            setText(dictation.userChange(value, caret));
            if (!value) setSkillsOnly(false);
            setDismissed(false);
            setError("");
          }}
          onSelectionChange={setCursor}
          onFocusChange={(focused) => setDismissed(!focused)}
          onKeyDown={handleKey}
          onPaste={handlePaste}
        />
        <div className="hive-composer-footer flex items-center gap-2 px-3 pb-3">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = ""; // so picking the same file again still works
            }}
          />
          <div
            className="hive-composer-controls"
            role="group"
            aria-label="Model and session controls"
            tabIndex={0}
          >
            <div className="hive-composer-model flex items-center">
              {trailing}
            </div>
            <div className="hive-composer-options flex items-center">
              {children}
            </div>
          </div>
          <div className="hive-composer-actions ml-auto flex min-w-0 max-w-full items-center gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              className="rounded-md text-muted-foreground"
              title="Attach files"
              aria-label="Attach files"
              onClick={() => picker.current?.click()}
            >
              <Plus />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              className={cn(
                "rounded-md text-muted-foreground",
                dictating && "bg-primary/10 hover:bg-primary/15",
              )}
              title={dictating ? "Stop dictation" : "Dictate"}
              aria-label={dictating ? "Stop dictation" : "Dictate"}
              aria-pressed={dictating}
              onMouseDown={(e) => e.preventDefault()} // keep the caret where it is
              onClick={dictation.toggle}
            >
              {/* While dictating, the mic turns into an orb that moves with your voice. */}
              {dictating ? (
                <MatrixOrb
                  state={
                    dictation.phase === "listening" ? "listening" : "thinking"
                  }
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
              disabled={
                !busy &&
                (disabled ||
                  submitting ||
                  (!text.trim() && images.length === 0))
              }
              onClick={busy ? onStop : send}
            >
              {busy ? <Square className="fill-current" /> : <ArrowUp />}
            </Button>
          </div>
        </div>
      </div>
      {dictating && (
        <p role="status" className="mt-1 px-3 text-xs text-muted-foreground">
          {DICTATION_LABELS[dictation.phase]}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 px-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {dictation.error && (
        <p
          role="alert"
          className="mt-2 flex items-center gap-2 px-2 text-xs text-destructive"
        >
          {dictation.error === "model-missing"
            ? "The speech model for your dictation language isn't downloaded."
            : dictation.error === "mic-denied"
              ? "Hive may not use the microphone. Allow it in System Settings, then try again."
              : `Dictation stopped: ${dictation.error}`}
          {dictation.error === "model-missing" && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                dictation.clearError();
                openDictationSettings();
              }}
            >
              Open Settings
            </Button>
          )}
          {dictation.error === "mic-denied" && (
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                rpc.request.openExternal({
                  url: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
                })
              }
            >
              Open Privacy Settings
            </Button>
          )}
          <Button
            variant="quiet"
            size="icon-xs"
            className="ml-auto size-5"
            aria-label="Dismiss"
            onClick={dictation.clearError}
          >
            <X className="size-3" />
          </Button>
        </p>
      )}
    </div>
  );
}

// The status text next to the orb for each live dictation phase.
const DICTATION_LABELS: Record<string, string> = {
  starting: "Starting",
  listening: "Listening",
  stopping: "Finishing",
};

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

// Reads a file as base64 for sending. Images also keep the data URL as their thumbnail.
function readAttachment(file: File): Promise<Pending> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      const image = IMAGE_TYPES.includes(file.type);
      resolve({
        name: file.name || (image ? "pasted image" : "pasted file"),
        mediaType: file.type || "application/octet-stream",
        data: url.slice(url.indexOf(",") + 1),
        preview: image ? url : "",
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
