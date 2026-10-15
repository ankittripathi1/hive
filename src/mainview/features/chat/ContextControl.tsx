import { useEffect, useState } from "react";
import { Popover } from "radix-ui";
import { Gauge, LoaderCircle } from "lucide-react";
import type { Bee } from "../../../shared/bee";
import { PROVIDER_NAMES } from "../../../shared/bee";
import { rpc } from "@/rpc";
import { Button } from "@/shared/ui/button";

// Context belongs to the active provider. Transcript history stays in Hive.
export function ContextControl({ bee, active = true }: { bee: Bee; active?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const context = bee.context;
  const percent = context ? Math.round((context.used / context.window) * 100) : undefined;
  async function compact() {
    setError("");
    setPending(true);
    try {
      await rpc.request.compactContext({ beeId: bee.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(open) => {
        setOpen(open);
        if (open && !bee.busy && bee.providerSessionId)
          void rpc.request.refreshContext({ beeId: bee.id }).catch(() => {});
      }}
    >
      <Popover.Trigger asChild>
        <button
          aria-label="Manage context"
          className="flex h-7 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          {bee.compacting ? (
            <LoaderCircle className="size-3.5 motion-safe:animate-spin" />
          ) : (
            <Gauge className="size-3.5" />
          )}
          {bee.compacting
            ? "Compacting…"
            : percent === undefined
              ? "Context"
              : `${percent}% context`}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={10}
          className="hive-popover z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
        >
          <div className="font-medium">
            {PROVIDER_NAMES[bee.provider]} context
          </div>
          {context ? (
            <>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-label="Context used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, percent!)}
              >
                <div
                  className="h-full bg-primary"
                  style={{ width: `${Math.min(100, percent!)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {context.used.toLocaleString()} / {context.window.toLocaleString()} tokens
                {context.estimated ? " · estimate" : ""}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              No context reading yet. It appears when this provider reports usage.
              {bee.provider === "claude" && " Some Claude Code versions don’t expose it."}
              {bee.provider === "ollama" && " Local context usage is not reported yet."}
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Compaction lets the provider summarize its working context. Hive keeps your full
            transcript.
          </p>
          <Button
            className="mt-3 w-full"
            size="sm"
            variant="secondary"
            disabled={bee.busy || pending || !bee.providerSessionId}
            onClick={compact}
          >
            {bee.compacting || pending ? "Compacting context…" : "Compact context"}
          </Button>
          {error && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          )}
          {bee.handoffBrief && (
            <details className="mt-4 border-t pt-3 text-xs">
              <summary className="cursor-pointer font-medium">Provider switch brief</summary>
              <p className="my-2 text-muted-foreground">
                This brief goes with your next message. The full transcript is not resent.
              </p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-sans">
                {bee.handoffBrief}
              </pre>
            </details>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
