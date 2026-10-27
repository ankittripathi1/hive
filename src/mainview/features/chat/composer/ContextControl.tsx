import { useEffect, useState, type CSSProperties } from "react";
import { ArrowDownToLine, CircleHelp, LoaderCircle } from "lucide-react";
import type { Bee } from "@shared/bee";
import { PROVIDER_NAMES } from "@shared/bee";
import { rpc } from "@/rpc";
import { Button } from "@/shared/ui/button";
import { compactNumber } from "@/shared/format";
import { CONTEXT_CELLS, contextMeter } from "../contextMeter";

// Use the provider's current reading, never lifetime usage or invented shares.
export function ContextControl({ bee }: { bee: Bee }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [highlight, setHighlight] = useState(false);
  const meter = contextMeter(bee.context);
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

  return <div className="hive-context-window">
    <div className="px-4 pb-3">
      <div className="flex items-baseline gap-2" role="status" aria-live="polite">
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{meter ? compactNumber(meter.used) : "—"}</span>
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{meter ? `of ${compactNumber(meter.limit)} tokens` : "Waiting for usage"}</span>
        {meter && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums" data-warning={meter.percent >= 80 || undefined}>{meter.percent}%</span>}
      </div>
      <div className="hive-context-field" data-highlight={highlight || undefined} data-busy={compacting || undefined} aria-hidden="true">
        {Array.from({ length: CONTEXT_CELLS }, (_, index) => <span key={index} className="hive-context-cell" data-used={meter && index < meter.filled || undefined} style={{ "--cell-index": index } as CSSProperties} />)}
      </div>
      <div className="mt-3 space-y-0.5 text-xs">
        <div className="flex min-h-9 items-center gap-2 rounded-lg px-2 hover:bg-muted/40" onPointerEnter={() => setHighlight(true)} onPointerLeave={() => setHighlight(false)}>
          <span className="size-2 shrink-0 rounded-[2px] bg-chart-4" />
          <span className="flex-1">Session context</span>
          <span className="tabular-nums text-muted-foreground">{meter ? compactNumber(meter.used) : "Not reported"}</span>
          <Button size="xs" variant="muted" disabled={bee.busy || compacting || !bee.providerSessionId} onClick={compact}>
            {compacting ? <LoaderCircle className="size-3 motion-safe:animate-spin" /> : <ArrowDownToLine className="size-3" />}
            {compacting ? "Compacting…" : "Compact"}
          </Button>
        </div>
        <div className="flex min-h-8 items-center gap-2 px-2 text-muted-foreground">
          <span className="size-2 shrink-0 rounded-[2px] bg-muted" />
          <span className="flex-1">Available space</span>
          <span className="tabular-nums">{meter ? compactNumber(meter.remaining) : "—"}</span>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><CircleHelp className="mt-1 size-3 shrink-0" />
        <span>{meter ? `${PROVIDER_NAMES[bee.provider]} reports total context${bee.context?.estimated ? " as an estimate" : ""}; a breakdown by files, tools, and messages isn’t available.` : `No context reading from ${PROVIDER_NAMES[bee.provider]} yet. Usage appears when the provider reports it.`}</span>
      </p>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {bee.handoffBrief && <details className="mt-3 rounded-lg bg-muted/30 p-2 text-xs">
        <summary className="cursor-pointer font-medium">Provider switch brief</summary>
        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans leading-5">{bee.handoffBrief}</pre>
      </details>}
    </div>
    <div className="hive-session-tray flex items-center gap-2 px-4 py-3 text-[11px] text-muted-foreground" aria-live="polite">
      <span className="size-1.5 shrink-0 rounded-full bg-chart-4" />
      {compacting ? "Summarizing context. Your transcript stays saved." : meter ? `${compactNumber(meter.remaining)} tokens free · Compaction keeps your transcript.` : "Your conversation stays saved in Hive."}
    </div>
  </div>;
}
