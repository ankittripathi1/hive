import { forwardRef, useState } from "react";
import { ChevronRight, FilePlus, FileText, Folder, FolderPlus, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { Markdown } from "@/shared/Markdown";
import { NoteEditor } from "./NoteEditor";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import type { NoteEntry } from "@shared/notes";

type Props = {
  title: string; // "Notes" or "Docs"
  tree: NoteEntry[];
  openPath: string | null;
  content: string | null; // content of openPath, null while loading
  onOpen: (path: string) => void;
  onSave: (path: string, content: string) => void;
  onCreate: (path: string) => void; // path typed by the user, like "dsa/arrays"
  onDelete: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onDeleteFolder: (path: string) => void; // and every note in it
};

// What the inline name input is adding, and in which folder ("" is the top).
type Adding = { kind: "note" | "folder"; parent: string };

// The notes pane: the file tree on the left, the open note on the right.
// Presentational only. The parent loads the tree and the note, and saves.
export function NotesView(props: Props) {
  const { title, tree, openPath, content, onOpen, onSave, onCreate } = props;
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [draft, setDraft] = useState<{ path: string; text: string } | null>(null);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [vimMode, setVimMode] = useStoredFlag("hive.notesVim", true);

  const editing = draft !== null && draft.path === openPath;
  const text = editing ? draft.text : content;
  const dirty = editing && draft.text !== content;

  // Saves the open note, but only when its text changed. No save when clean.
  function save() {
    if (draft && draft.path === openPath && draft.text !== content) onSave(draft.path, draft.text);
  }

  // Switches the note between preview and edit. Leaving edit saves when changed.
  function switchMode(next: "preview" | "edit") {
    if (mode === "edit" && next === "preview") save();
    setMode(next);
  }

  // Opens another note. The editor of the current one saves when changed.
  function openNote(path: string) {
    if (mode === "edit") save();
    setMode("preview");
    onOpen(path);
  }

  // Shows the name input inside `parent`, and opens that folder so it's seen.
  function startAdding(kind: Adding["kind"], parent: string) {
    setCollapsed((folders) => folders.filter((f) => f !== parent));
    setAdding({ kind, parent });
  }

  // Adds the note or folder typed in the name input. An empty name just closes it.
  function finishAdding(name: string) {
    const target = adding;
    setAdding(null);
    if (!target || !name.trim()) return;
    const path = target.parent ? `${target.parent}/${name.trim()}` : name.trim();
    if (target.kind === "folder") return props.onCreateFolder(path);
    if (mode === "edit") save();
    setMode("edit"); // a new note is empty, so open it ready to type
    onCreate(path);
  }

  // Collapses or expands one folder of the tree.
  function toggleFolder(path: string) {
    setCollapsed((folders) => (folders.includes(path) ? folders.filter((f) => f !== path) : [...folders, path]));
  }

  return (
    <div className="flex h-full min-h-0 min-w-0">
      <aside className="bg-sidebar mr-1.5 flex w-60 shrink-0 flex-col">
        <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center justify-between hive-section-header px-3">
          <span className="text-sm font-medium">{title}</span>
          <div className="electrobun-webkit-app-region-no-drag flex items-center">
            <Button variant="ghost" size="sm" onClick={() => startAdding("note", "")}>
              <FilePlus className="size-4" />
              New note
            </Button>
            <Button variant="ghost" size="icon-sm" title="New folder" aria-label="New folder" onClick={() => startAdding("folder", "")}>
              <FolderPlus className="size-4" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="p-2 text-sm">
            {tree.length === 0 && !adding && <p className="px-2 py-4 text-muted-foreground">No notes yet.</p>}
            <Tree
              entries={tree}
              parent=""
              depth={0}
              ctx={{
                openPath,
                collapsed,
                adding,
                onOpen: openNote,
                onToggle: toggleFolder,
                onDelete: props.onDelete,
                onDeleteFolder: props.onDeleteFolder,
                onStartAdding: startAdding,
                onFinishAdding: finishAdding,
              }}
            />
          </div>
        </div>
      </aside>
      <main className="hive-surface flex min-h-0 min-w-0 flex-1 flex-col">
        {openPath === null ? (
          <div className="electrobun-webkit-app-region-drag flex flex-1 items-center justify-center text-sm text-muted-foreground">
            Pick a note on the left.
          </div>
        ) : (
          <>
            <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 hive-section-header px-4">
              <span className="min-w-0 flex-1 truncate text-sm" title={openPath}>
                {folderOf(openPath) && <span className="text-muted-foreground">{folderOf(openPath)} / </span>}
                <span className="font-medium">{noteName(openPath)}</span>
              </span>
              {dirty && <span className="text-xs text-muted-foreground">Unsaved</span>}
              {mode === "edit" && (
                <Button
                  type="button"
                  variant="quiet"
                  size="xs"
                  title="Vim keys in the editor. :w saves."
                  aria-pressed={vimMode}
                  className="electrobun-webkit-app-region-no-drag border font-normal"
                  onClick={() => setVimMode(!vimMode)}
                >
                  Vim
                </Button>
              )}
              <div className="electrobun-webkit-app-region-no-drag flex gap-0.5 rounded-md border p-0.5">
                <button
                  className={cn("rounded px-2 py-0.5 text-xs", mode === "preview" ? "bg-muted" : "text-muted-foreground")}
                  onClick={() => switchMode("preview")}
                >
                  Preview
                </button>
                <button
                  className={cn("rounded px-2 py-0.5 text-xs", mode === "edit" ? "bg-muted" : "text-muted-foreground")}
                  onClick={() => switchMode("edit")}
                >
                  Edit
                </button>
              </div>
            </div>
            {text === null ? (
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading...</div>
            ) : mode === "preview" ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                {text.trim() === "" ? (
                  <p className="px-8 py-10 text-sm text-muted-foreground">
                    This note is empty. Click Edit to write.
                  </p>
                ) : (
                  // The Markdown styles are sized for chat. These make a note read like a page.
                  <div className="px-8 py-10 text-[15px] [&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:text-3xl [&_h1:first-child]:mt-0 [&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:text-2xl [&_h2:first-child]:mt-0 [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-lg [&_li]:leading-relaxed [&_p]:mb-3 [&_pre]:text-[13px]">
                    <Markdown>{text}</Markdown>
                  </div>
                )}
              </div>
            ) : (
              <NoteEditor
                key={openPath}
                initial={text}
                vimMode={vimMode}
                onChange={(next) => setDraft({ path: openPath, text: next })}
                onSave={save}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

type TreeCtx = {
  openPath: string | null;
  collapsed: string[];
  adding: Adding | null;
  onOpen: (path: string) => void;
  onToggle: (path: string) => void;
  onDelete: (path: string) => void;
  onDeleteFolder: (path: string) => void;
  onStartAdding: (kind: Adding["kind"], parent: string) => void;
  onFinishAdding: (name: string) => void;
};

// Left padding of a tree row at `depth`. Rows indent with padding, not
// margins, so every row's highlight starts at the same left edge.
const indent = (depth: number) => ({ paddingLeft: 8 + depth * 14 });

// The rows of one folder ("" is the top): the name input when adding here,
// then folders, then notes.
function Tree({ entries, parent, depth, ctx }: { entries: NoteEntry[]; parent: string; depth: number; ctx: TreeCtx }) {
  return (
    <div className="space-y-0.5">
      {ctx.adding?.parent === parent && <NameInput kind={ctx.adding.kind} depth={depth} onDone={ctx.onFinishAdding} />}
      {entries.map((entry) =>
        entry.children ? (
          <div key={entry.path} className="space-y-0.5">
            <FolderRow entry={entry} depth={depth} ctx={ctx} />
            {!ctx.collapsed.includes(entry.path) && (
              <Tree entries={entry.children} parent={entry.path} depth={depth + 1} ctx={ctx} />
            )}
          </div>
        ) : (
          <NoteRow
            key={entry.path}
            entry={entry}
            depth={depth}
            active={ctx.openPath === entry.path}
            onOpen={() => ctx.onOpen(entry.path)}
            onDelete={() => ctx.onDelete(entry.path)}
          />
        ),
      )}
    </div>
  );
}

// One folder in the tree. Hovering it shows + (new note inside) and a "..."
// menu with New folder and Delete.
function FolderRow({ entry, depth, ctx }: { entry: NoteEntry; depth: number; ctx: TreeCtx }) {
  const [armed, setArmed] = useState(false); // Delete was clicked once
  const expanded = !ctx.collapsed.includes(entry.path);

  return (
    <div className="group/row flex h-7 items-center rounded-md pr-1 hover:bg-muted">
      <button
        aria-expanded={expanded}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 pr-2 text-left"
        style={indent(depth)}
        onClick={() => ctx.onToggle(entry.path)}
      >
        <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")} />
        <span className="min-w-0 flex-1 truncate">{entry.name}</span>
      </button>
      <RowActions>
        <RowButton title="New note here" onClick={() => ctx.onStartAdding("note", entry.path)}>
          <Plus />
        </RowButton>
        <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
          <DropdownMenuTrigger asChild>
            <RowButton title="More">
              <MoreHorizontal />
            </RowButton>
          </DropdownMenuTrigger>
          {/* Keeps focus in the name box that "New folder" opens. By default the
              menu moves focus back to its button, which would close the box. */}
          <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem onSelect={() => ctx.onStartAdding("folder", entry.path)}>
              <FolderPlus />
              New folder
            </DropdownMenuItem>
            {/* Deleting can't be undone, so the first click only asks again. */}
            <DropdownMenuItem
              destructive
              onSelect={(e) => {
                if (armed) return ctx.onDeleteFolder(entry.path);
                e.preventDefault();
                setArmed(true);
              }}
            >
              <Trash2 />
              {armed ? "Delete it and its notes?" : "Delete"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </RowActions>
    </div>
  );
}

type NoteRowProps = { entry: NoteEntry; depth: number; active: boolean; onOpen: () => void; onDelete: () => void };

// One note in the tree. Hovering it shows a "..." menu with Delete.
function NoteRow({ entry, depth, active, onOpen, onDelete }: NoteRowProps) {
  const [armed, setArmed] = useState(false); // Delete was clicked once

  return (
    <div
      className={cn(
        "group/row flex h-7 items-center rounded-md pr-1 text-muted-foreground hover:bg-muted",
        active && "bg-muted text-foreground",
      )}
    >
      <button className="flex h-full min-w-0 flex-1 items-center gap-1.5 pr-2 text-left" style={indent(depth)} onClick={onOpen}>
        <FileText className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{noteName(entry.name)}</span>
      </button>
      <RowActions>
        <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
          <DropdownMenuTrigger asChild>
            <RowButton title="More">
              <MoreHorizontal />
            </RowButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {/* Deleting can't be undone, so the first click only asks again. */}
            <DropdownMenuItem
              destructive
              onSelect={(e) => {
                if (armed) return onDelete();
                e.preventDefault();
                setArmed(true);
              }}
            >
              <Trash2 />
              {armed ? "Delete for good?" : "Delete"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </RowActions>
    </div>
  );
}

// The name box for a new note or folder, shown as a row in the tree.
// Enter adds it. Escape or clicking away cancels.
function NameInput({ kind, depth, onDone }: { kind: Adding["kind"]; depth: number; onDone: (name: string) => void }) {
  const Icon = kind === "note" ? FileText : Folder;
  return (
    <div className="flex h-7 items-center gap-1.5 rounded-md bg-muted pr-2" style={indent(depth)}>
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        autoFocus
        placeholder={kind === "note" ? "Note name" : "Folder name"}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        onKeyDown={(e) => {
          if (e.key === "Enter") onDone(e.currentTarget.value);
          if (e.key === "Escape") onDone("");
        }}
        onBlur={() => onDone("")}
      />
    </div>
  );
}

// The buttons at the end of a row. Shown on hover, on focus, or while a menu is open.
function RowActions({ children }: { children: React.ReactNode }) {
  return (
    <span className="hidden items-center gap-0.5 text-muted-foreground group-hover/row:flex group-focus-within/row:flex has-[[data-state=open]]:flex">
      {children}
    </span>
  );
}

// A tiny icon button inside a row. It forwards its ref, so a menu can use it as its trigger.
const RowButton = forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(function RowButton(
  { title, children, ...rest },
  ref,
) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="quiet"
      size="icon-xs"
      title={title}
      aria-label={title}
      className="size-5 hover:bg-background/70 data-[state=open]:bg-background/70 [&_svg]:size-3.5"
      {...rest}
    >
      {children}
    </Button>
  );
});

// A true/false value kept in localStorage under `key`.
function useStoredFlag(key: string, fallback: boolean): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "true";
  });
  function change(next: boolean) {
    localStorage.setItem(key, String(next));
    setOn(next);
  }
  return [on, change];
}

// A note's name without its folder or the .md ending, like "arrays".
function noteName(path: string): string {
  return path.split("/").pop()!.replace(/\.md$/, "");
}

// The folders of a note's path, like "dsa" for "dsa/arrays.md". Empty at the top.
function folderOf(path: string): string {
  return path.split("/").slice(0, -1).join(" / ");
}
