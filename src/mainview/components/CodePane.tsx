import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, RefreshCw, Maximize2, Minimize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Bee } from "../../shared/bee";
import type { FileContent, FileDiff } from "../../shared/files";
import { rpc } from "../rpc";
import { DiffView } from "./DiffView";
import { FileTree } from "./FileTree";
import { FileViewer } from "./FileViewer";
import { paneWidth } from "../lib/paneWidth";

type Props = {
  cwd: string; // the project folder, used when there's no bee yet
  bee?: Bee;
  onClose: () => void;
};

// The right-hand pane: what the bee changed, and the files it works on.
// "Changes" shows the bee's branch since it left its base (plus anything not
// committed yet), or just the uncommitted changes for a bee in the main
// folder. It reloads when the bee finishes a turn, and on Refresh.
export function CodePane({ cwd, bee, onClose }: Props) {
  const [tab, setTab] = useState<"changes" | "files">("changes");
  const [diffs, setDiffs] = useState<FileDiff[] | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [open, setOpen] = useState<FileContent | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [reloads, setReloads] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pane = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [available, setAvailable] = useState(800);
  const [width, setWidth] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem("hive.codePaneWidth"));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  });
  const shownWidth = paneWidth(expanded ? available * 0.65 : width ?? available * 0.45, available);
  const minimum = paneWidth(0, available);
  const maximum = paneWidth(Infinity, available);

  useLayoutEffect(() => {
    const parent = pane.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() => {
      if (parent.clientWidth) setAvailable(parent.clientWidth);
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  function saveWidth(next: number) {
    const clamped = paneWidth(next, available);
    setExpanded(false);
    setWidth(clamped);
    localStorage.setItem("hive.codePaneWidth", String(clamped));
  }

  // Where the bee's files are: its worktree, or the project folder.
  const root = bee?.worktree?.path ?? cwd;
  const base = bee?.worktree?.base;
  // Changes when the bee goes idle, so a finished turn shows its edits.
  const idleMark = bee && !bee.busy ? bee.updatedAt : 0;

  useEffect(() => {
    rpc.request.getDiff({ cwd: root, base }).then(setDiffs, () => setDiffs([]));
    rpc.request.listFiles({ cwd: root }).then(setFiles, () => setFiles([]));
  }, [root, base, idleMark, reloads]);

  useEffect(() => {
    if (!selectedPath) return;
    let cancelled = false;
    setLoadingFile(true);
    setFileError("");
    rpc.request.readFile({ cwd: root, path: selectedPath }).then(
      (file) => { if (!cancelled) setOpen(file); },
      () => { if (!cancelled) setFileError("Couldn't read this file. Select it again or refresh to retry."); },
    ).finally(() => { if (!cancelled) setLoadingFile(false); });
    return () => { cancelled = true; };
  }, [root, selectedPath, idleMark, reloads]);

  return (
    <aside ref={pane} aria-label="Files and changes" className="relative flex min-h-0 min-w-0 shrink-0 flex-col border-l bg-card" style={{ width: shownWidth }}>
      <div
        role="separator"
        aria-label="Resize files and changes pane"
        aria-orientation="vertical"
        aria-valuemin={Math.round(minimum)}
        aria-valuemax={Math.round(maximum)}
        aria-valuenow={Math.round(shownWidth)}
        aria-valuetext={`${Math.round(shownWidth)} pixels`}
        tabIndex={0}
        title="Drag to resize · Arrow keys to adjust · Double-click to reset"
        className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none hover:bg-primary/20 focus-visible:bg-primary/20 focus-visible:outline-2 focus-visible:outline-ring"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width: shownWidth };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setExpanded(false);
          setWidth(paneWidth(drag.current.width + drag.current.x - event.clientX, available));
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          saveWidth(drag.current.width + drag.current.x - event.clientX);
          drag.current = null;
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onDoubleClick={() => saveWidth(available * 0.45)}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 50 : 10;
          const next = event.key === "ArrowLeft" ? shownWidth + step
            : event.key === "ArrowRight" ? shownWidth - step
            : event.key === "Home" ? minimum : event.key === "End" ? maximum : null;
          if (next === null) return;
          event.preventDefault();
          saveWidth(next);
        }}
      />
      <header className="hive-toolbar electrobun-webkit-app-region-drag flex min-h-12 shrink-0 flex-wrap items-center gap-1 px-2 py-2">
        <div className="electrobun-webkit-app-region-no-drag flex gap-1">
          <TabButton active={tab === "changes"} onClick={() => setTab("changes")}>
            Changes{diffs && diffs.length > 0 ? ` ${diffs.length}` : ""}
          </TabButton>
          <TabButton active={tab === "files"} onClick={() => setTab("files")}>
            Files
          </TabButton>
        </div>
        <div className="electrobun-webkit-app-region-no-drag ml-auto flex gap-1">
          <Button size="icon-sm" variant="ghost" title={expanded ? "Restore code pane width" : "Expand code pane"} aria-label={expanded ? "Restore code pane width" : "Expand code pane"} onClick={() => setExpanded((value) => !value)}>
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Button size="icon-sm" variant="ghost" title="Refresh" onClick={() => setReloads((n) => n + 1)}>
            <RefreshCw />
          </Button>
          <Button size="icon-sm" variant="ghost" title="Open in your editor" onClick={() => rpc.request.openInEditor({ path: root })}>
            <ExternalLink />
          </Button>
          <Button size="icon-sm" variant="ghost" title="Close files and changes" aria-label="Close files and changes" onClick={onClose}><X /></Button>
        </div>
      </header>

      {tab === "changes" &&
        (diffs ? <DiffView diffs={diffs} /> : <p className="p-3 text-sm text-muted-foreground">Loading changes...</p>)}

      {tab === "files" && (
        <div className="flex min-h-0 flex-1">
          <div className="w-2/5 max-w-40 shrink-0 overflow-auto border-r bg-muted/20 p-1">
            <FileTree files={files} selected={selectedPath ?? undefined} onSelect={(path) => { setSelectedPath(path); if (path === selectedPath) setReloads((n) => n + 1); }} />
          </div>
          {loadingFile ? (
            <p role="status" className="p-3 text-xs text-muted-foreground">Loading file…</p>
          ) : fileError ? (
            <p role="alert" className="p-3 text-xs text-destructive">{fileError}</p>
          ) : open ? (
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
