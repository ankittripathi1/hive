import type { FileContent } from "../../shared/files";
import { useMemo } from "react";
import { codeLanguage, highlightLines } from "../lib/highlight";

// Shows a file from readFile with line numbers, or a message for large and binary files.
export function FileViewer({ file }: { file: FileContent }) {
  const lines = useMemo(() => file.content === "" ? [] : highlightLines(file.content, file.path), [file.content, file.path]);
  const shown = [...lines];
  if (file.content.endsWith("\n")) shown.pop();

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b bg-muted/30 px-3 py-2 text-xs">
        <span className="min-w-0 flex-1 truncate font-mono" title={file.path}>{file.path}</span>
        <span className="shrink-0 text-muted-foreground">{codeLanguage(file.path) ?? "Plain text"}</span>
      </header>
      {file.tooBig || file.binary ? (
        <p className="p-3 text-sm text-muted-foreground">
          {file.tooBig ? "File is too large to display (over 500 KB)." : "Binary file cannot be displayed."}
        </p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto font-mono text-xs" tabIndex={0} aria-label={`Content of ${file.path}`}>
          <div className="code-syntax w-max min-w-full py-2">
            {shown.map((line, index) => (
              <div key={index} className="flex leading-5 hover:bg-muted/40">
                <span aria-hidden="true" className="sticky left-0 w-12 shrink-0 select-none border-r bg-background pr-3 text-right text-muted-foreground">{index + 1}</span>
                <pre className="min-h-5 flex-1 px-3" dangerouslySetInnerHTML={{ __html: line }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
