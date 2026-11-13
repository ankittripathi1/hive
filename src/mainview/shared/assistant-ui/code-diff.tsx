import { cn } from "@/shared/utils";

// A compact transcript preview; the Changes pane keeps its full split/syntax viewer.
export function CodeDiff({ path, text }: { path: string; text: string }) {
  const lines = text.split("\n");
  const added = lines.filter((line) => line.startsWith("+") && !line.startsWith("+++")).length;
  const removed = lines.filter((line) => line.startsWith("-") && !line.startsWith("---")).length;
  return <section data-slot="code-diff" className="min-w-0 overflow-hidden rounded-lg border text-xs">
    <div className="flex items-start gap-3 border-b bg-muted/40 px-3 py-2">
      <span className="min-w-0 flex-1 break-all font-mono">{path || "File changes"}</span>
      <span className="shrink-0 font-mono tabular-nums" aria-label={`${added} additions, ${removed} deletions`}><span className="text-added">+{added}</span> <span className="text-removed">−{removed}</span></span>
    </div>
    <div tabIndex={0} aria-label={`Code changes for ${path || "file"}`} className="max-h-80 overflow-auto font-mono text-[0.6875rem] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <pre className="code-syntax w-max min-w-full py-2 leading-relaxed">{lines.map((line, i) => <span key={i} className={cn("block px-3", line.startsWith("+") && !line.startsWith("+++") && "bg-added/10 text-added", line.startsWith("-") && !line.startsWith("---") && "bg-removed/10 text-removed", line.startsWith("@@") && "bg-muted text-muted-foreground")}>{line || " "}</span>)}</pre>
    </div>
  </section>;
}
