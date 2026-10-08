import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FileDiff } from "../../shared/files";

// Added and deleted line counts for one file.
function counts(diff: FileDiff) {
  let add = 0;
  let del = 0;
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      if (line.kind === "add") add++;
      else if (line.kind === "del") del++;
    }
  }
  return { add, del };
}

// Shows getDiff output with a summary and one collapsible section per changed file.
export function DiffView({ diffs }: { diffs: FileDiff[] }) {
  if (diffs.length === 0) return <p className="p-3 text-sm text-muted-foreground">No changes yet.</p>;
  const totals = diffs.reduce((total, diff) => {
    const count = counts(diff);
    return { add: total.add + count.add, del: total.del + count.del };
  }, { add: 0, del: 0 });

  return (
    <section className="min-h-0 min-w-0 overflow-auto">
      <p className="border-b px-3 py-2 text-sm">
        {diffs.length} {diffs.length === 1 ? "file" : "files"} changed, +{totals.add} -{totals.del}
      </p>
      {diffs.map((diff) => <FileSection key={diff.path} diff={diff} initiallyOpen={diffs.length < 10} />)}
    </section>
  );
}

// One changed file: a header with its status and counts, and its hunks when open.
function FileSection({ diff, initiallyOpen }: { diff: FileDiff; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const count = counts(diff);
  return (
    <div className="min-w-0 border-b">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline focus-visible:outline-ring"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight aria-hidden="true" className={cn("size-3 shrink-0 text-muted-foreground", open && "rotate-90")} />
        <span className="text-xs text-muted-foreground">{diff.status}</span>
        <span className="min-w-0 flex-1 break-all">{diff.oldPath ? `${diff.oldPath} -> ${diff.path}` : diff.path}</span>
        <span className="shrink-0 font-mono text-xs">+{count.add} -{count.del}</span>
      </button>
      {open && (diff.binary ? (
        <p className="px-3 pb-3 text-sm text-muted-foreground">Binary file changed</p>
      ) : (
        <div className="overflow-auto font-mono text-xs" tabIndex={0} aria-label={`Diff for ${diff.path}`}>
          <div className="w-max min-w-full">
            {diff.hunks.map((hunk, index) => (
              <div key={index}>
                <pre className="bg-muted px-3 py-1 text-muted-foreground">{hunk.header}</pre>
                {hunk.lines.map((line, lineIndex) => (
                  <div key={lineIndex} className={cn(
                    "flex leading-5",
                    line.kind === "add" && "bg-emerald-500/10 text-emerald-300",
                    line.kind === "del" && "bg-red-500/10 text-red-300",
                  )}>
                    <span aria-hidden="true" className="w-12 shrink-0 select-none pr-2 text-right text-muted-foreground">{line.oldNo}</span>
                    <span aria-hidden="true" className="w-12 shrink-0 select-none pr-2 text-right text-muted-foreground">{line.newNo}</span>
                    <span className="w-4 shrink-0 select-none">{line.kind === "add" ? "+" : line.kind === "del" ? "-" : " "}</span>
                    <pre className="min-h-5 flex-1 pr-3">{line.text}</pre>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
