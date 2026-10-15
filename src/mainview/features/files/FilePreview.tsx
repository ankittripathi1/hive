import { createContext, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { rpc } from "@/rpc";
import { highlightLines } from "@/shared/highlight";
import { Button } from "@/shared/ui/button";
import { FileIcon } from "@/shared/FileIcon";

// Excalidraw is large, so it loads only when a drawing is opened.
const DrawingEditor = lazy(() => import("./DrawingEditor"));

export type OpenFile = { path: string; line?: number };
export const OpenFileContext = createContext<((file: OpenFile) => void) | null>(null);

// A single read-only preview beside the chat; opening another link replaces it.
// .excalidraw files open as an editable drawing instead.
export function FilePreview({ cwd, file, reloadKey, onClose }: {
  cwd: string; file: OpenFile; reloadKey: string; onClose: () => void;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState("");
  const selectedLine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    setContent(null);
    setError("");
    rpc.request.readProjectFile({ cwd, path: file.path }).then(
      (text) => { if (!cancelled) setContent(text); },
      (e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { cancelled = true; };
  }, [cwd, file.path, reloadKey]);
  const drawing = file.path.endsWith(".excalidraw");
  const lines = useMemo(() => content === null || drawing ? [] : highlightLines(content, file.path), [content, file.path, drawing]);
  useEffect(() => { selectedLine.current?.scrollIntoView({ block: "center" }); }, [lines, file.line]);
  const path = file.path.startsWith("/") ? file.path : `${cwd}/${file.path}`;
  return (
    <aside aria-label={`File preview: ${file.path}`} className="hive-surface flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-3">
        <div className="flex min-w-0 items-center gap-2 rounded-md bg-muted/50 px-3 py-2" title={path}>
          <FileIcon path={file.path} />
          <span className="truncate text-sm font-medium">{file.path.split("/").pop()}</span>
        </div>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{drawing ? "Saves to file" : "Read only"}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Open file in your editor" title="Open in your editor" onClick={() => rpc.request.openInEditor({ path })}><ExternalLink /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Close file preview" title="Close file preview" onClick={onClose}><X /></Button>
      </header>
      <p className="truncate border-b border-border/60 px-4 py-2 text-xs text-muted-foreground" title={path}>{file.path}</p>
      {error ? <p role="alert" className="p-4 text-sm text-destructive">Couldn't preview this file: {error}</p>
        : content === null ? <p role="status" className="p-4 text-sm text-muted-foreground">Loading file…</p>
        : drawing ? <Suspense fallback={<p role="status" className="p-4 text-sm text-muted-foreground">Loading drawing…</p>}><DrawingEditor cwd={cwd} path={file.path} content={content} /></Suspense>
        : content === "" ? <p className="p-4 text-sm text-muted-foreground">This file is empty.</p>
        : <div tabIndex={0} aria-label="File contents" className="code-syntax min-h-0 flex-1 overflow-auto py-3 font-mono text-xs leading-6 outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-muted-foreground/50">
          {lines.map((html, index) => <div key={index} ref={index + 1 === file.line ? selectedLine : undefined} className={`flex w-max min-w-full ${index + 1 === file.line ? "bg-primary/10" : ""}`}>
            <span aria-hidden className="sticky left-0 w-14 shrink-0 select-none bg-background pr-4 text-right text-muted-foreground">{index + 1}</span>
            <pre className="pr-6" dangerouslySetInnerHTML={{ __html: html || " " }} />
          </div>)}
        </div>}
    </aside>
  );
}
