import { useEffect, useState } from "react";
import type { NoteEntry } from "@shared/notes";
import type { NotesKind } from "@shared/rpc";
import { rpc } from "@/rpc";
import { NotesView } from "./NotesView";

// Loads and saves notes or docs for NotesView. The tree reloads every few
// seconds, because the Queen and bees write notes while the user watches.
// `request` opens a note picked elsewhere, like in the quick switcher. Each new
// request object opens its note once, even when the path is the same.
export function NotesPage({ kind, request }: { kind: NotesKind; request?: { path: string } }) {
  const [tree, setTree] = useState<NoteEntry[]>([]);
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => rpc.request.listNotes({ kind }).then(setTree);
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [kind]);

  useEffect(() => {
    if (request) open(request.path);
  }, [request]);

  function open(path: string) {
    setOpenPath(path);
    setContent(null);
    rpc.request.readNote({ kind, path }).then(setContent);
  }

  // Runs a change and shows its error, so a failed save or delete is never silent.
  async function attempt(what: string, run: () => Promise<void>) {
    try {
      await run();
      setError(null);
    } catch (e) {
      setError(`Could not ${what}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const save = (path: string, text: string) =>
    attempt("save", async () => {
      await rpc.request.writeNote({ kind, path, content: text });
      if (path === openPath) setContent(text);
    });

  const create = (path: string) =>
    attempt("create the note", async () => {
      const created = await rpc.request.createNote({ kind, path });
      setTree(await rpc.request.listNotes({ kind }));
      open(created);
    });

  const remove = (path: string) =>
    attempt("delete the note", async () => {
      await rpc.request.deleteNote({ kind, path });
      if (path === openPath) {
        setOpenPath(null);
        setContent(null);
      }
      setTree(await rpc.request.listNotes({ kind }));
    });

  const createFolder = (path: string) =>
    attempt("create the folder", async () => {
      await rpc.request.createFolder({ kind, path });
      setTree(await rpc.request.listNotes({ kind }));
    });

  const removeFolder = (path: string) =>
    attempt("delete the folder", async () => {
      await rpc.request.deleteFolder({ kind, path });
      if (openPath?.startsWith(`${path}/`)) {
        setOpenPath(null);
        setContent(null);
      }
      setTree(await rpc.request.listNotes({ kind }));
    });

  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      {error && (
        <button
          type="button"
          onClick={() => setError(null)}
          className="absolute right-4 bottom-4 z-10 max-w-sm rounded-md border border-destructive/40 bg-background px-3 py-2 text-left text-sm text-destructive shadow-md"
        >
          {error}
        </button>
      )}
      <NotesView
        title={kind === "notes" ? "Notes" : "Docs"}
        tree={tree}
        openPath={openPath}
        content={content}
        onOpen={open}
        onSave={save}
        onCreate={create}
        onDelete={remove}
        onCreateFolder={createFolder}
        onDeleteFolder={removeFolder}
      />
    </div>
  );
}
