import { useEffect, useState, type ReactNode } from "react";
import { Command } from "cmdk";
import { ArrowDownUp, CornerDownLeft, FileText, NotebookPen, Search } from "lucide-react";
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
  pickPrompt?: string; // when set, only `items` show, with this as the search hint
};

// The ⌘P quick switcher: jump to a project, session, note or doc, or run a
// command. It loads the notes and docs each time it opens, so new ones show.
// With `pickPrompt` it is a plain picker over `items`, like choosing a project.
export function QuickSwitcher({ open, onOpenChange, items, onOpenNote, pickPrompt }: Props) {
  const [notes, setNotes] = useState<{ kind: NotesKind; path: string; name: string }[]>([]);
  useEffect(() => {
    if (!open || pickPrompt) return;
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
      rows: pickPrompt ? [] : notes.map((note) => ({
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
      overlayClassName="fixed inset-0 z-50 bg-black/30"
      contentClassName="hive-command-menu fixed top-[15vh] left-1/2 z-50 w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-xl"
    >
      <div className="flex items-center gap-3 px-5">
      <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <Command.Input
        autoFocus
        aria-label={pickPrompt ?? "Search projects, sessions, notes and commands"}
        placeholder={pickPrompt ?? "Go to a project, session, note or command"}
        className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      <kbd className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">esc</kbd>
      </div>
      <Command.List className="max-h-[min(24rem,60vh)] overflow-y-auto px-2 pb-2">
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
                className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm outline-none select-none data-[selected=true]:bg-muted/70 data-[selected=true]:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
              >
                {row.icon}
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px]">{row.label}</span>{row.hint && <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{row.hint}</span>}</span>
                {row.shortcut && <kbd className="ml-auto shrink-0 rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">{row.shortcut}</kbd>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
      <footer className="hive-session-tray flex flex-wrap items-center gap-4 px-5 py-3 text-[10px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><ArrowDownUp aria-hidden="true" className="size-3" />Navigate</span><span className="inline-flex items-center gap-1.5"><CornerDownLeft aria-hidden="true" className="size-3" />Open</span><span className="ml-auto">Quick switcher</span></footer>
    </Command.Dialog>
  );
}

// Every note file in a notes tree, with folders left out.
export function noteFiles(tree: NoteEntry[]): { path: string; name: string }[] {
  return tree.flatMap((entry) => entry.children ? noteFiles(entry.children) : [{ path: entry.path, name: entry.name }]);
}
