import { useEffect, useState, type CSSProperties } from "react";
import { Popover } from "radix-ui";
import { Check, ChevronDown, RefreshCw, Search } from "lucide-react";
import type { ProviderId, ProviderInfo } from "../../shared/bee";
import { ProviderIcon } from "./ProviderIcon";
import { cn } from "@/lib/utils";
import { refreshProviders } from "../rpc";

type Props = {
  providers: ProviderInfo[];
  provider: ProviderId;
  model: string;
  disabled?: boolean;
  openRequest?: number;
  onSelect: (provider: ProviderId, model: string) => void;
  effort?: string;
  efforts?: string[];
  onEffortChange?: (effort: string) => void;
};
const effortDescriptions: Record<string, string> = {
  low: "Faster responses for straightforward tasks.",
  medium: "Balances speed and depth for everyday work.",
  high: "More reasoning for complex tasks.",
  xhigh: "Deeper reasoning for difficult problems.",
  max: "Maximum reasoning for demanding tasks.",
  ultra: "Most intensive reasoning for the hardest tasks.",
};
// Browsing another provider doesn't switch the session until a model is chosen.
export function ModelPicker({ providers, provider, model, disabled, onSelect, effort, efforts, onEffortChange, openRequest }: Props) {
  const [open, setOpen] = useState(false);
  const [browse, setBrowse] = useState(provider);
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  async function refresh() {
    setRefreshing(true);
    setRefreshError("");
    try { await refreshProviders(); }
    catch { setRefreshError("Couldn’t refresh models. Please try again."); }
    finally { setRefreshing(false); }
  }
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useEffect(() => {
    if (!openRequest || disabled) return;
    setBrowse(provider);
    setQuery("");
    setOpen(true);
  }, [openRequest]);
  const current = providers.find((p) => p.id === provider);
  const selected = providers.find((p) => p.id === browse);
  const models =
    selected?.models.filter((m) =>
      `${m.name} ${m.id} ${m.description ?? ""}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setBrowse(provider);
          setQuery("");
        }
      }}
    >
      <Popover.Trigger asChild>
        <button
          disabled={disabled}
          aria-label="Choose provider and model"
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <ProviderIcon provider={provider} />
          <span className="max-w-52 truncate">
            {current?.models.find((m) => m.id === model)?.name ?? (model || "Choose model")}
          </span>
          <span className="hidden text-muted-foreground sm:inline">
            · {current?.name ?? provider}
          </span>
          <ChevronDown className="size-3 shrink-0" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={10}
          className="hive-popover z-50 w-[30rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none"
        >
          <div className="flex items-center gap-2 border-b px-3 py-2.5">
            <Search className="size-4 text-muted-foreground" />
            <input
              aria-label="Search models"
              placeholder="Search models…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <button type="button" aria-label="Refresh models" title="Refresh models" disabled={refreshing}
              onClick={refresh} className="rounded-md p-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
              <RefreshCw className={cn("size-4", refreshing && "motion-safe:animate-spin")} />
            </button>
          </div>
          <div className="grid grid-cols-[minmax(7rem,1fr)_minmax(0,2fr)]">
            <div
              aria-label="Providers"
              className="max-h-72 space-y-1 overflow-y-auto border-r bg-sidebar/50 p-2"
            >
              {providers.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={browse === p.id}
                  onClick={() => {
                    setBrowse(p.id);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-md px-2 py-2 text-left text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                    browse === p.id && "bg-secondary text-secondary-foreground",
                  )}
                >
                  <ProviderIcon provider={p.id} />
                  <span className="min-w-0 truncate">{p.name}</span>
                </button>
              ))}
            </div>
            <div
              className="max-h-72 overflow-y-auto p-2"
              aria-label={`${selected?.name ?? "Provider"} models`}
            >
              {browse === "ollama" && (
                <p role="status" className="px-2 py-1 text-xs text-muted-foreground">
                  {refreshing ? "Checking Ollama…" : selected?.error ? "Ollama unavailable" : "Connected to local Ollama"}
                </p>
              )}
              {models.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSelect(browse, m.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2 rounded-md p-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ProviderIcon provider={browse} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm">{m.name}</span>
                    {m.description && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {m.description}
                      </span>
                    )}
                  </span>
                  {provider === browse && model === m.id && (
                    <Check aria-label="Selected" className="mt-0.5 size-4 shrink-0 text-primary" />
                  )}
                </button>
              ))}
              {!models.length && (
                <p className="p-3 text-xs text-muted-foreground">
                  {query ? "No matching models." : selected?.error ?? (browse === "ollama"
                    ? "No local coding models found. Download a model with tool support using ollama pull qwen3.5:4b, then refresh."
                    : "No models available for this provider yet.")}
                </p>
              )}
            </div>
          </div>
          {refreshError && <p role="alert" className="border-t px-3 py-2 text-xs text-destructive">{refreshError}</p>}
          {browse === "ollama" && <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            Runs on this laptop. Set Ollama’s context length to at least 64k for coding. Local Auto accepts edits and asks before shell commands.
          </p>}
          {!!efforts?.length && browse === provider && (
            <div className="space-y-2.5 border-t bg-sidebar/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Reasoning effort</span>
                <span className="text-[0.6875rem] text-muted-foreground">Current session</span>
              </div>
              <div
                role="group"
                aria-label="Reasoning effort"
                className="grid grid-cols-3 gap-1 rounded-lg border bg-background/50 p-1 sm:[grid-template-columns:repeat(var(--effort-count),minmax(0,1fr))]"
                style={{ "--effort-count": efforts.length } as CSSProperties}
              >
                {efforts.map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled || !onEffortChange}
                    aria-pressed={effort === value}
                    title={effortDescriptions[value]}
                    onClick={() => onEffortChange?.(value)}
                    className={cn(
                      "min-w-0 rounded-md border border-transparent px-1 py-2 text-xs whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                      effort === value && "border-primary/30 bg-primary/10 font-semibold text-primary",
                    )}
                  >
                    {value === "xhigh" ? "Extra high" : value.charAt(0).toUpperCase() + value.slice(1)}
                  </button>
                ))}
              </div>
              <p className="min-h-8 text-xs leading-4 text-muted-foreground">
                {effortDescriptions[effort ?? ""] ?? "Choose how much reasoning the model uses."}
              </p>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
