import { useState } from "react";
import { ChevronRight, FilePlus, FileText } from "lucide-react";
import { Markdown } from "./Markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { NoteEntry } from "../../shared/notes";

type Props = {
  title: string; // "Notes" or "Docs"
  tree: NoteEntry[];
  openPath: string | null;
  content: string | null; // content of openPath, null while loading
  onOpen: (path: string) => void;
  onSave: (path: string, content: string) => void;
  onCreate: (path: string) => void; // path typed by the user, like "dsa/arrays"
};

// The notes pane: the file tree on the left, the open note on the right.
// Presentational only. The parent loads the tree and the note, and saves.
export function NotesView({ title, tree, openPath, content, onOpen, onSave, onCreate }: Props) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [draft, setDraft] = useState<{ path: string; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newPath, setNewPath] = useState("");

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

  // Creates a note from the inline input. An empty path just closes the input.
  function create() {
    const path = newPath.trim();
    setCreating(false);
    setNewPath("");
    if (path) onCreate(path);
  }

  // Collapses or expands one folder of the tree.
  function toggleFolder(path: string) {
    setCollapsed((folders) => (folders.includes(path) ? folders.filter((f) => f !== path) : [...folders, path]));
  }

  return (
    <div className="flex h-full min-w-0">
      <aside className="flex w-60 shrink-0 flex-col border-r">
        <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center justify-between border-b px-3">
          <span className="text-sm font-medium">{title}</span>
          <Button variant="ghost" size="sm" className="electrobun-webkit-app-region-no-drag" onClick={() => setCreating(true)}>
            <FilePlus className="size-4" />
            New note
          </Button>
        </div>
        {creating && (
          <div className="border-b p-3">
            <Input
              autoFocus
              placeholder="like dsa/arrays"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") create();
                if (e.key === "Escape") {
                  setCreating(false);
                  setNewPath("");
                }
              }}
            />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-0.5 p-3 pt-0 text-sm">
            {tree.length === 0 ? (
              <p className="px-2 py-4 text-muted-foreground">No notes yet.</p>
            ) : (
              <Tree entries={tree} openPath={openPath} collapsed={collapsed} onOpen={openNote} onToggle={toggleFolder} />
            )}
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        {openPath === null ? (
          <div className="electrobun-webkit-app-region-drag flex flex-1 items-center justify-center text-sm text-muted-foreground">
            Pick a note on the left.
          </div>
        ) : (
          <>
            <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 border-b px-4">
              <span className="min-w-0 flex-1 truncate text-sm font-medium" title={openPath}>
                {openPath.split("/").pop()}
              </span>
              {text !== null && <span className="text-xs text-muted-foreground">{dirty ? "Unsaved" : "Saved"}</span>}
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
                <div className="mx-auto max-w-3xl px-6 py-6 text-sm">
                  <Markdown>{text}</Markdown>
                </div>
              </div>
            ) : (
              <textarea
                className="mx-auto min-h-0 w-full max-w-3xl flex-1 resize-none bg-transparent px-6 py-6 font-mono text-sm outline-none"
                value={text}
                onChange={(e) => openPath && setDraft({ path: openPath, text: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "s") {
                    e.preventDefault();
                    save();
                  }
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

type TreeProps = {
  entries: NoteEntry[];
  openPath: string | null;
  collapsed: string[];
  onOpen: (path: string) => void;
  onToggle: (path: string) => void;
};

// One level of the file tree. Folders can be collapsed, files open the note.
function Tree({ entries, openPath, collapsed, onOpen, onToggle }: TreeProps) {
  return (
    <div className="space-y-0.5">
      {entries.map((entry) => {
        if (entry.children) {
          const expanded = !collapsed.includes(entry.path);
          return (
            <div key={entry.path}>
              <button
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-muted"
                onClick={() => onToggle(entry.path)}
              >
                <ChevronRight
                  className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")}
                />
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              </button>
              {expanded && (
                <div className="pl-3">
                  <Tree
                    entries={entry.children}
                    openPath={openPath}
                    collapsed={collapsed}
                    onOpen={onOpen}
                    onToggle={onToggle}
                  />
                </div>
              )}
            </div>
          );
        }
        const active = openPath === entry.path;
        return (
          <button
            key={entry.path}
            className={cn(
              "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-muted-foreground hover:bg-muted",
              active && "bg-muted text-foreground",
            )}
            onClick={() => onOpen(entry.path)}
          >
            <FileText className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
          </button>
        );
      })}
    </div>
  );
}
