import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Bee } from "../../shared/bee";
import type { FileContent, FileDiff } from "../../shared/files";
import { rpc } from "../rpc";
import { DiffView } from "./DiffView";
import { FileTree } from "./FileTree";
import { FileViewer } from "./FileViewer";

type Props = {
  cwd: string; // the project folder, used when there's no bee yet
  bee?: Bee;
};

// The right-hand pane: what the bee changed, and the files it works on.
// "Changes" shows the bee's branch since it left its base (plus anything not
// committed yet), or just the uncommitted changes for a bee in the main
// folder. It reloads when the bee finishes a turn, and on Refresh.
export function CodePane({ cwd, bee }: Props) {
  const [tab, setTab] = useState<"changes" | "files">("changes");
  const [diffs, setDiffs] = useState<FileDiff[] | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [open, setOpen] = useState<FileContent | null>(null);
  const [reloads, setReloads] = useState(0);

  // Where the bee's files are: its worktree, or the project folder.
  const root = bee?.worktree?.path ?? cwd;
  const base = bee?.worktree?.base;
  // Changes when the bee goes idle, so a finished turn shows its edits.
  const idleMark = bee && !bee.busy ? bee.updatedAt : 0;

  useEffect(() => {
    rpc.request.getDiff({ cwd: root, base }).then(setDiffs, () => setDiffs([]));
    rpc.request.listFiles({ cwd: root }).then(setFiles, () => setFiles([]));
  }, [root, base, idleMark, reloads]);

  function openFile(path: string) {
    rpc.request.readFile({ cwd: root, path }).then(setOpen);
  }

  return (
    <aside className="flex w-[42%] max-w-[720px] min-w-[360px] shrink-0 flex-col border-l">
      <header className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-1 border-b px-2">
        <div className="electrobun-webkit-app-region-no-drag flex gap-1">
          <TabButton active={tab === "changes"} onClick={() => setTab("changes")}>
            Changes{diffs && diffs.length > 0 ? ` ${diffs.length}` : ""}
          </TabButton>
          <TabButton active={tab === "files"} onClick={() => setTab("files")}>
            Files
          </TabButton>
        </div>
        <div className="electrobun-webkit-app-region-no-drag ml-auto flex gap-1">
          <Button size="icon-sm" variant="ghost" title="Refresh" onClick={() => setReloads((n) => n + 1)}>
            <RefreshCw />
          </Button>
          <Button size="icon-sm" variant="ghost" title="Open in your editor" onClick={() => rpc.request.openInEditor({ path: root })}>
            <ExternalLink />
          </Button>
        </div>
      </header>

      {tab === "changes" &&
        (diffs ? <DiffView diffs={diffs} /> : <p className="p-3 text-sm text-muted-foreground">Loading changes...</p>)}

      {tab === "files" && (
        <div className="flex min-h-0 flex-1">
          <div className="w-56 shrink-0 overflow-auto border-r p-1">
            <FileTree files={files} selected={open?.path} onSelect={openFile} />
          </div>
          {open ? (
            <FileViewer file={open} />
          ) : (
            <p className="p-3 text-sm text-muted-foreground">Pick a file on the left.</p>
          )}
        </div>
      )}
    </aside>
  );
}

// A small text tab in the pane's header.
function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-md px-2.5 py-1 text-sm text-muted-foreground hover:text-foreground",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
    </button>
  );
}
