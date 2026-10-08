import type { FileContent } from "../../shared/files";

// Shows a file from readFile with line numbers, or a message for large and binary files.
export function FileViewer({ file }: { file: FileContent }) {
  const lines = file.content === "" ? [] : file.content.split("\n");
  if (file.content.endsWith("\n")) lines.pop();

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="shrink-0 break-all border-b px-3 py-2 text-sm">{file.path}</header>
      {file.tooBig || file.binary ? (
        <p className="p-3 text-sm text-muted-foreground">
          {file.tooBig ? "File is too large to display (over 500 KB)." : "Binary file cannot be displayed."}
        </p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto font-mono text-xs" tabIndex={0} aria-label={`Content of ${file.path}`}>
          <div className="w-max min-w-full py-2">
            {lines.map((line, index) => (
              <div key={index} className="flex leading-5">
                <span aria-hidden="true" className="w-14 shrink-0 select-none pr-3 text-right text-muted-foreground">{index + 1}</span>
                <pre className="min-h-5 flex-1 pr-3">{line}</pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
