import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DiffHunk, DiffLine, FileDiff } from "../../shared/files";
import { splitDiffLines } from "../lib/diff";
import { highlightLines } from "../lib/highlight";

type Layout = "split" | "unified";
function counts(diff: FileDiff) {
  let add = 0;
  let del = 0;
  for (const hunk of diff.hunks) for (const line of hunk.lines) {
    if (line.kind === "add") add++;
    else if (line.kind === "del") del++;
  }
  return { add, del };
}

export function DiffView({ diffs }: { diffs: FileDiff[] }) {
  const [layout, setLayout] = useState<Layout>(() => localStorage.getItem("hive.diffLayout") === "unified" ? "unified" : "split");
  const totals = diffs.reduce((total, diff) => {
    const count = counts(diff);
    return { add: total.add + count.add, del: total.del + count.del };
  }, { add: 0, del: 0 });
  if (diffs.length === 0) return <p className="p-4 text-sm text-muted-foreground">No changes yet.</p>;
  return (
    <section className="min-h-0 min-w-0 flex-1 overflow-auto">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-2">
        <p className="text-xs text-muted-foreground">
          {diffs.length} {diffs.length === 1 ? "file" : "files"} changed
          <span className="ml-2 font-mono text-added">+{totals.add}</span>
          <span className="ml-2 font-mono text-removed">−{totals.del}</span>
        </p>
        <div role="group" aria-label="Diff layout" className="flex rounded-md border bg-muted/40 p-0.5">
          {(["split", "unified"] as const).map((mode) => (
            <button key={mode} aria-pressed={layout === mode} onClick={() => { setLayout(mode); localStorage.setItem("hive.diffLayout", mode); }} className={cn("rounded px-2 py-1 text-xs capitalize text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring", layout === mode && "bg-background text-foreground shadow-sm")}>{mode}</button>
          ))}
        </div>
      </div>
      {diffs.map((diff) => <FileSection key={diff.path} diff={diff} layout={layout} initiallyOpen={diffs.length < 10} />)}
    </section>
  );
}

function FileSection({ diff, initiallyOpen, layout }: { diff: FileDiff; initiallyOpen: boolean; layout: Layout }) {
  const [open, setOpen] = useState(initiallyOpen);
  const count = counts(diff);
  return (
    <div className="min-w-0 border-b">
      <button type="button" className="flex w-full items-center gap-2 px-3 py-3 text-left text-xs hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight aria-hidden className={cn("size-3 shrink-0 text-muted-foreground", open && "rotate-90")} />
        <span className="rounded bg-muted px-1.5 py-0.5 text-[0.625rem] capitalize text-muted-foreground">{diff.status}</span>
        <span className="min-w-0 flex-1 truncate font-mono" title={diff.path}>{diff.oldPath ? `${diff.oldPath} → ${diff.path}` : diff.path}</span>
        <span className="shrink-0 font-mono text-added">+{count.add}</span>
        <span className="shrink-0 font-mono text-removed">−{count.del}</span>
      </button>
      {open && (diff.binary ? <p className="px-3 pb-3 text-xs text-muted-foreground">Binary file changed</p> : diff.hunks.length === 0 ? <p className="px-3 pb-3 text-xs text-muted-foreground">No text changes.</p> : (
        <div className="code-syntax overflow-auto font-mono text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" tabIndex={0} aria-label={`Diff for ${diff.path}`}>
          {layout === "split" && <div className="grid min-w-[640px] grid-cols-2 border-y bg-muted/40 text-[0.6875rem] text-muted-foreground"><span className="border-r px-3 py-1.5">Before · {diff.oldPath ?? diff.path}</span><span className="px-3 py-1.5">After · {diff.path}</span></div>}
          {diff.hunks.map((hunk, index) => <Hunk key={index} hunk={hunk} path={diff.path} layout={layout} />)}
        </div>
      ))}
    </div>
  );
}

function Hunk({ hunk, path, layout }: { hunk: DiffHunk; path: string; layout: Layout }) {
  const syntax = useMemo(() => {
    function side(exclude: DiffLine["kind"]) {
      const lines = hunk.lines.filter((line) => line.kind !== exclude);
      const highlighted = highlightLines(lines.map((line) => line.text).join("\n"), path);
      return new Map(lines.map((line, i) => [line, highlighted[i]]));
    }
    return { left: side("add"), right: side("del") };
  }, [hunk, path]);
  return (
    <div className={layout === "split" ? "min-w-[640px]" : "w-max min-w-full"}>
      <pre className="border-y bg-muted/30 px-3 py-1.5 text-[0.625rem] text-muted-foreground">{hunk.header}</pre>
      {layout === "split" ? (
        <table className="w-full table-fixed border-collapse"><tbody>
          {splitDiffLines(hunk.lines).map((row, i) => <tr key={i}>
            <td className={cn("w-1/2 border-r p-0 align-top", row.left ? row.left.kind === "del" && "bg-removed/10" : "bg-muted/30")}><CodeLine line={row.left} side="left" html={row.left && syntax.left.get(row.left)} /></td>
            <td className={cn("w-1/2 p-0 align-top", row.right ? row.right.kind === "add" && "bg-added/10" : "bg-muted/30")}><CodeLine line={row.right} side="right" html={row.right && syntax.right.get(row.right)} /></td>
          </tr>)}
        </tbody></table>
      ) : hunk.lines.map((line, i) => (
        <div key={i} className={cn("flex leading-5", line.kind === "add" && "bg-added/10", line.kind === "del" && "bg-removed/10")}>
          <span aria-hidden className="w-10 shrink-0 select-none pr-2 text-right text-muted-foreground">{line.oldNo}</span>
          <span aria-hidden className="w-10 shrink-0 select-none pr-2 text-right text-muted-foreground">{line.newNo}</span>
          <CodeLine line={line} html={(line.kind === "del" ? syntax.left : syntax.right).get(line)} />
        </div>
      ))}
    </div>
  );
}

function CodeLine({ line, side, html }: { line?: DiffLine; side?: "left" | "right"; html?: string }) {
  return <div className="flex min-h-5 leading-5">
    {side && <span aria-hidden className="w-10 shrink-0 select-none pr-2 text-right text-muted-foreground">{side === "left" ? line?.oldNo : line?.newNo}</span>}
    <span aria-hidden className={cn("w-4 shrink-0 select-none", line?.kind === "add" && "text-added", line?.kind === "del" && "text-removed")}>{line?.kind === "add" ? "+" : line?.kind === "del" ? "−" : " "}</span>
    <pre className="min-h-5 min-w-0 flex-1 whitespace-pre-wrap break-all pr-3" dangerouslySetInnerHTML={{ __html: html ?? "" }} />
  </div>;
}
