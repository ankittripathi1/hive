import { useEffect, useState, type ReactNode } from "react";
import { Command } from "cmdk";
import { FileText, NotebookPen } from "lucide-react";
import type { NoteEntry } from "@shared/notes";
import type { NotesKind } from "@shared/rpc";
import { rpc } from "@/rpc";

// One row in the switcher. `hint` shows faded after the label and is searched too.
export type SwitcherItem = {
  id: string;
  group: "Projects" | "Sessions" | "Notes" | "Commands";
  label: string;
  hint?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: SwitcherItem[];
  onOpenNote: (kind: NotesKind, path: string) => void;
};

// The ⌘P quick switcher: jump to a project, session, note or doc, or run a
// command. It loads the notes and docs each time it opens, so new ones show.
export function QuickSwitcher({ open, onOpenChange, items, onOpenNote }: Props) {
  const [notes, setNotes] = useState<{ kind: NotesKind; path: string; name: string }[]>([]);
  useEffect(() => {
    if (!open) return;
    let current = true;
    Promise.all((["notes", "docs"] as const).map((kind) =>
      rpc.request.listNotes({ kind }).then((tree) => noteFiles(tree).map((note) => ({ kind, ...note })), () => []),
    )).then((lists) => current && setNotes(lists.flat()));
    return () => { current = false; };
  }, [open]);

  function pick(run: () => void) {
    onOpenChange(false);
    run();
  }

  const groups: { heading: string; rows: SwitcherItem[] }[] = [
    { heading: "Projects", rows: items.filter((item) => item.group === "Projects") },
    { heading: "Sessions", rows: items.filter((item) => item.group === "Sessions") },
    {
      heading: "Notes and docs",
      rows: notes.map((note) => ({
        id: `${note.kind}:${note.path}`,
        group: "Notes",
        label: note.name,
        hint: `${note.kind === "notes" ? "Notes" : "Docs"} / ${note.path}`,
        icon: note.kind === "notes" ? <NotebookPen /> : <FileText />,
        run: () => onOpenNote(note.kind, note.path),
      })),
    },
    { heading: "Commands", rows: items.filter((item) => item.group === "Commands") },
  ];

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Quick switcher"
      loop
      overlayClassName="fixed inset-0 z-50 bg-black/20"
      contentClassName="fixed top-[15vh] left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
    >
      <Command.Input
        autoFocus
        placeholder="Go to a project, session, note or command"
        className="h-11 w-full border-b border-border bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
      />
      <Command.List className="max-h-[min(24rem,60vh)] overflow-y-auto p-1.5">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing found</Command.Empty>
        {groups.map(({ heading, rows }) => rows.length > 0 && (
          <Command.Group
            key={heading}
            heading={heading}
            className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {rows.map((row) => (
              <Command.Item
                key={row.id}
                value={row.id}
                keywords={[row.label, row.hint ?? ""]}
                onSelect={() => pick(row.run)}
                className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none select-none data-[selected=true]:bg-accent/60 data-[selected=true]:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
              >
                {row.icon}
                <span className="shrink-0 truncate">{row.label}</span>
                {row.hint && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{row.hint}</span>}
                {row.shortcut && <kbd className="ml-auto shrink-0 text-xs text-muted-foreground">{row.shortcut}</kbd>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}

// Every note file in a notes tree, with folders left out.
export function noteFiles(tree: NoteEntry[]): { path: string; name: string }[] {
  return tree.flatMap((entry) => entry.children ? noteFiles(entry.children) : [{ path: entry.path, name: entry.name }]);
}
