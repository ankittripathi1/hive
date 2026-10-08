import { useEffect, useState } from "react";
import type { NoteEntry } from "../../shared/notes";
import type { NotesKind } from "../../shared/rpc";
import { rpc } from "../rpc";
import { NotesView } from "./NotesView";

// Loads and saves notes or docs for NotesView. The tree reloads every few
// seconds, because the Queen and bees write notes while the user watches.
export function NotesPage({ kind }: { kind: NotesKind }) {
  const [tree, setTree] = useState<NoteEntry[]>([]);
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);

  useEffect(() => {
    const load = () => rpc.request.listNotes({ kind }).then(setTree);
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [kind]);

  function open(path: string) {
    setOpenPath(path);
    setContent(null);
    rpc.request.readNote({ kind, path }).then(setContent);
  }

  async function save(path: string, text: string) {
    await rpc.request.writeNote({ kind, path, content: text });
    if (path === openPath) setContent(text);
  }

  async function create(path: string) {
    const created = await rpc.request.createNote({ kind, path });
    setTree(await rpc.request.listNotes({ kind }));
    open(created);
  }

  return (
    <div className="min-w-0 flex-1">
      <NotesView
        title={kind === "notes" ? "Notes" : "Docs"}
        tree={tree}
        openPath={openPath}
        content={content}
        onOpen={open}
        onSave={save}
        onCreate={create}
      />
    </div>
  );
}
