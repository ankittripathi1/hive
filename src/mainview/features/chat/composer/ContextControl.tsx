import { useEffect, useState, type CSSProperties } from "react";
import { ArrowDownToLine, CircleHelp, LoaderCircle } from "lucide-react";
import type { Bee } from "@shared/bee";
import { PROVIDER_NAMES } from "@shared/bee";
import { rpc } from "@/rpc";
import { Button } from "@/shared/ui/button";
import { compactNumber } from "@/shared/format";
import { contextField, contextMeter } from "../contextMeter";

const PART_COLORS = ["var(--chart-4)", "var(--chart-3)", "var(--chart-2)", "var(--chart-1)", "var(--chart-5)"];

// Use the provider's current reading, never lifetime usage or invented shares.
export function ContextControl({ bee }: { bee: Bee }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [highlight, setHighlight] = useState<number | null>(null);
  const meter = contextMeter(bee.context);
  const field = contextField(bee.context);
  const hasBreakdown = !!bee.context?.categories?.length || !!bee.context?.details?.length;
  const latestUsage = bee.context?.latestUsage;
  const compacting = bee.compacting || pending;
  useEffect(() => {
    if (!bee.busy && bee.providerSessionId) {
      void rpc.request.refreshContext({ beeId: bee.id }).catch(() => setError("Couldn’t refresh context. Showing the last available reading."));
    }
  }, [bee.id, bee.provider, bee.busy, bee.providerSessionId]);

  async function compact() {
    setError("");
    setPending(true);
    try { await rpc.request.compactContext({ beeId: bee.id }); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setPending(false); }
  }

  return <div className="hive-context-window flex min-h-0 flex-col">
    <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-3">
      <div className="flex items-baseline gap-2" role="status" aria-live="polite">
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{meter ? compactNumber(meter.used) : "—"}</span>
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{meter ? `of ${compactNumber(meter.limit)} tokens` : "Waiting for usage"}</span>
        {meter && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums" data-warning={meter.percent >= 80 || undefined}>{meter.percent}%</span>}
      </div>
      <div className="hive-context-field" data-busy={compacting || undefined} aria-hidden="true" onPointerLeave={() => setHighlight(null)}>
        {field.cells.map((part, index) => <span key={index} className="hive-context-cell" data-used={part !== null && field.parts[part].kind === "used" || undefined} data-reserve={part !== null && field.parts[part].kind === "buffer" || undefined} data-dim={highlight !== null && part !== highlight || undefined} onPointerEnter={(event) => { if (event.pointerType === "mouse") setHighlight(part); }} style={{ "--cell-index": index, "--context-color": part !== null ? PART_COLORS[part % PART_COLORS.length] : undefined } as CSSProperties} />)}
      </div>
      <div className="mt-3 space-y-0.5 text-xs">
        {field.parts.map((part, index) => <div key={`${part.kind}:${part.name}`} className="flex min-h-8 items-center gap-2 rounded-lg px-2 hover:bg-muted/40" onPointerEnter={(event) => { if (event.pointerType === "mouse") setHighlight(index); }} onPointerLeave={() => setHighlight(null)}>
          <span className="size-2 shrink-0 rounded-[2px]" style={{ background: part.kind === "used" ? PART_COLORS[index % PART_COLORS.length] : "var(--muted-foreground)", opacity: part.kind === "used" ? 1 : 0.4 }} />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{part.name}</span>
          {(part.kind === "deferred" || part.kind === "buffer") && <span className="text-[10px] text-muted-foreground">{part.kind === "deferred" ? "Outside window" : "Reserved"}</span>}
          <span className="shrink-0 tabular-nums text-muted-foreground">{part.tokens.toLocaleString()}</span>
        </div>)}
      </div>
      {!!bee.context?.details?.length && <div className="mt-3 space-y-1">
        <p className="px-2 pb-1 text-[10px] font-medium tracking-wide text-muted-foreground">DETAILS · {bee.context.estimated ? "ESTIMATED TOKENS" : "TOKENS"}</p>
        {bee.context.details.map((group) => <details key={group.name} className="rounded-lg bg-muted/25 px-2 py-2 text-xs">
          <summary className="cursor-pointer font-medium">{group.name} <span className="font-normal text-muted-foreground">· {group.items.length}</span></summary>
          <ul className="mt-2 space-y-2">{group.items.map((item, index) => <li key={`${item.name}:${index}`} className="flex items-start gap-3 pl-2"><span title={item.name} className="min-w-0 flex-1 break-words font-mono text-[10px] leading-5 [overflow-wrap:anywhere]">{item.name}</span><span className="shrink-0 py-0.5 tabular-nums text-muted-foreground">{item.tokens.toLocaleString()}</span></li>)}</ul>
        </details>)}
      </div>}
      {latestUsage && <section aria-label="Latest request usage" className="mt-3 rounded-lg bg-muted/25 px-2 py-2 text-xs">
        <h3 className="pb-2 text-[10px] font-medium tracking-wide text-muted-foreground">LATEST REQUEST · TOKENS</h3>
        <dl className="space-y-2">
          <div className="flex items-baseline gap-3"><dt className="flex-1 font-medium">Input</dt><dd className="tabular-nums">{latestUsage.inputTokens.toLocaleString()}</dd></div>
          {latestUsage.cachedInputTokens !== undefined && <div className="flex items-baseline gap-3 pl-3 text-muted-foreground"><dt className="flex-1">Cached input · included</dt><dd className="tabular-nums">{latestUsage.cachedInputTokens.toLocaleString()}</dd></div>}
          {latestUsage.cacheWriteInputTokens !== undefined && <div className="flex items-baseline gap-3 pl-3 text-muted-foreground"><dt className="flex-1">Cache writes · included in input</dt><dd className="tabular-nums">{latestUsage.cacheWriteInputTokens.toLocaleString()}</dd></div>}
          <div className="flex items-baseline gap-3"><dt className="flex-1 font-medium">Output</dt><dd className="tabular-nums">{latestUsage.outputTokens.toLocaleString()}</dd></div>
          {latestUsage.reasoningOutputTokens !== undefined && <div className="flex items-baseline gap-3 pl-3 text-muted-foreground"><dt className="flex-1">Reasoning · included</dt><dd className="tabular-nums">{latestUsage.reasoningOutputTokens.toLocaleString()}</dd></div>}
        </dl>
      </section>}
      <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><CircleHelp className="mt-1 size-3 shrink-0" />
        <span>{meter ? latestUsage ? `${PROVIDER_NAMES[bee.provider]}-reported usage for the latest request. Input covers instructions, conversation and tool results; output includes reasoning when reported. Cached input and reasoning are included in their parent totals. A per-file or system-prompt breakdown is not available.` : hasBreakdown ? `Provider-reported${bee.context?.estimated ? " estimates" : " counts"}. File details cover memory/instruction files; ordinary source-file reads are included in messages. Detail rows expand the totals above.` : `${PROVIDER_NAMES[bee.provider]} currently reports a total only. No per-file breakdown is available for this session.` : `No context reading from ${PROVIDER_NAMES[bee.provider]} yet. Usage appears when the provider reports it.`}</span>
      </p>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {bee.handoffBrief && <details className="mt-3 rounded-lg bg-muted/30 p-2 text-xs">
        <summary className="cursor-pointer font-medium">Provider switch brief</summary>
        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans leading-5">{bee.handoffBrief}</pre>
      </details>}
    </div>
    <div className="hive-session-tray flex shrink-0 items-center gap-2 px-4 py-3 text-[11px] text-muted-foreground">
      <span className="size-1.5 shrink-0 rounded-full bg-chart-4" />
      <span className="min-w-0 flex-1" aria-live="polite">{compacting ? "Summarizing context…" : meter ? `${compactNumber(meter.remaining)} tokens not in use` : "Your conversation stays saved in Hive."}</span>
      <Button size="xs" variant="muted" disabled={bee.busy || compacting || !bee.providerSessionId} onClick={compact}>
        {compacting ? <LoaderCircle className="size-3 motion-safe:animate-spin" /> : <ArrowDownToLine className="size-3" />}
        {compacting ? "Compacting…" : "Compact"}
      </Button>
    </div>
  </div>;
}
