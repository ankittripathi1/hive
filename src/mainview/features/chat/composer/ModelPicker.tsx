import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { Popover, Tooltip } from "radix-ui";
import { Brain, Boxes, Check, ChevronDown, ChevronRight, RefreshCw, Search } from "lucide-react";
import type { ProviderId, ProviderInfo } from "@shared/bee";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { modelSelectionBlockedReason } from "./modelSelection";
import { cn } from "@/shared/utils";
import { Button } from "@/shared/ui/button";
import { refreshProviders } from "@/rpc";

type Props = {
  providers: ProviderInfo[];
  provider: ProviderId;
  model: string;
  disabled?: boolean;
  busy?: boolean;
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
const effortLabel = (value: string) => value === "xhigh" ? "Extra high" : value.charAt(0).toUpperCase() + value.slice(1);

// Browsing another provider doesn't switch the session until a model is chosen.
export function ModelPicker({ providers, provider, model, disabled, busy = false, onSelect, effort, efforts, onEffortChange, openRequest }: Props) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"models" | "reasoning" | null>(null);
  const [browse, setBrowse] = useState(provider);
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const modelList = useRef<HTMLDivElement>(null);
  const reasoningList = useRef<HTMLDivElement>(null);
  const modelsControl = useRef<HTMLButtonElement>(null);
  const reasoningControl = useRef<HTMLButtonElement>(null);
  const pointerOpened = useRef(false);
  const providerHoverTimer = useRef<ReturnType<typeof setTimeout>>();
  const panelHoverTimer = useRef<ReturnType<typeof setTimeout>>();
  function cancelPanelHover() {
    clearTimeout(panelHoverTimer.current);
    panelHoverTimer.current = undefined;
  }
  function cancelProviderHover() {
    clearTimeout(providerHoverTimer.current);
    providerHoverTimer.current = undefined;
  }
  useEffect(() => cancelProviderHover, [open, panel]);
  useEffect(() => cancelPanelHover, [open, panel]);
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
    setPanel("models");
    pointerOpened.current = false;
    setOpen(true);
  }, [openRequest]);
  const current = providers.find((p) => p.id === provider);
  const selected = providers.find((p) => p.id === browse);
  const currentName = current?.models.find((m) => m.id === model)?.name ?? (model || "Choose model");
  const blockedReason = modelSelectionBlockedReason(provider, browse, busy);
  function showPanel(next: "models" | "reasoning", fromPointer: boolean) {
    cancelPanelHover();
    cancelProviderHover();
    pointerOpened.current = fromPointer;
    setPanel(next);
    if (!fromPointer && panel === next) {
      if (next === "models") searchInput.current?.focus();
      else reasoningList.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    }
  }
  // Crossing a sibling row on the way to a submenu must not replace it.
  // A deliberate hover switches after a short grace period; clicks stay instant.
  function hoverPanel(next: "models" | "reasoning") {
    cancelPanelHover();
    if (panel === next) return;
    if (panel === null) showPanel(next, true);
    else panelHoverTimer.current = setTimeout(() => showPanel(next, true), 300);
  }
  function browseProvider(next: ProviderId) {
    cancelProviderHover();
    if (next === browse) return;
    setBrowse(next);
    setQuery("");
  }
  function hoverProvider(next: ProviderId) {
    cancelProviderHover();
    if (next === browse) return;
    providerHoverTimer.current = setTimeout(() => browseProvider(next), 120);
  }
  const models = selected?.models.filter((m) =>
    `${m.name} ${m.id} ${m.description ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  ) ?? [];
  return (
    <Tooltip.Provider delayDuration={400}>
      <Popover.Root
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          setPanel(null);
          if (v) {
            setBrowse(provider);
            setQuery("");
          }
        }}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label="Choose provider and model"
            title={current?.name ?? provider}
            className="hive-model-trigger flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2 text-xs outline-none hover:bg-muted data-[state=open]:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <ProviderIcon provider={provider} className="size-3.5" />
            <span className="min-w-0 max-w-40 truncate">
              {currentName}
            </span>
            <ChevronDown aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label="Model and reasoning settings"
            side="top"
            align="end"
            sideOffset={8}
            collisionPadding={{ top: 12, right: 12, bottom: 24, left: 12 }}
            onKeyDown={moveFocus}
            className="hive-picker-card z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-popover p-1.5 text-popover-foreground outline-none"
          >
            <p className="px-2.5 py-2 text-[11px] font-medium text-muted-foreground">Model settings</p>
            <Popover.Root open={open && panel === "models"} onOpenChange={(value) => setPanel(value ? "models" : null)}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Models"
                  ref={modelsControl}
                  onMouseEnter={() => hoverPanel("models")}
                  onMouseLeave={cancelPanelHover}
                  onClick={(event) => { event.preventDefault(); showPanel("models", false); }}
                  onKeyDown={(event) => { if (event.key === "ArrowRight") { event.preventDefault(); showPanel("models", false); } }}
                  className={cn("flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", panel === "models" && "bg-muted")}
                >
                  <Boxes aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><span>Models</span>
                  <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <ProviderIcon provider={provider} className="size-3.5" />
                    <span className="max-w-28 truncate">{currentName}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  aria-label="Choose a model"
                  onMouseEnter={cancelPanelHover}
                  side="right"
                  align="start"
                  sideOffset={6}
                  collisionPadding={{ top: 12, right: 12, bottom: 24, left: 12 }}
                  onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    if (!pointerOpened.current) searchInput.current?.focus();
                  }}
                  onCloseAutoFocus={(event) => { if (pointerOpened.current) event.preventDefault(); }}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowLeft") return;
                    event.preventDefault();
                    setPanel(null);
                    modelsControl.current?.focus();
                  }}
                  className="hive-picker-card z-50 flex w-88 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl bg-popover text-popover-foreground outline-none"
                  // Keep the rail stationary when different providers have different list lengths.
                  style={{ height: "min(25rem, var(--radix-popover-content-available-height))" }}
                >
                  <div
                    role="group"
                    aria-label="Providers"
                    onKeyDown={moveFocus}
                    className="flex w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto bg-muted/25 p-1.5"
                  >
                    {providers.map((p) => (
                      <PickerHint key={p.id} text={p.name} side="left">
                        <button
                          type="button"
                          aria-label={p.name}
                          aria-pressed={browse === p.id}
                          onMouseEnter={() => hoverProvider(p.id)}
                          onMouseLeave={cancelProviderHover}
                          onFocus={() => browseProvider(p.id)}
                          onClick={() => browseProvider(p.id)}
                          className={cn(
                            "group flex size-9 shrink-0 items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                            browse === p.id && "bg-card shadow-sm",
                          )}
                        >
                          <ProviderIcon provider={p.id} className={cn("size-4", browse !== p.id && "opacity-60 group-hover:opacity-100 group-focus-visible:opacity-100")} />
                        </button>
                      </PickerHint>
                    ))}
                  </div>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <div className="flex shrink-0 items-center gap-2 px-3 py-2">
                      <Search aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                      <input
                        ref={searchInput}
                        aria-label="Search models"
                        placeholder="Search models…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            modelList.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                          }
                        }}
                        className="h-7 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                      />
                      <Button type="button" variant="quiet" size="icon-xs" aria-label="Refresh models" title="Refresh models" disabled={refreshing} onClick={refresh}>
                        <RefreshCw aria-hidden="true" className={cn("size-3.5", refreshing && "motion-safe:animate-spin")} />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3 pb-2 text-[10px] text-muted-foreground"><span className="min-w-0 truncate">{selected?.name ?? browse}</span><span className="shrink-0 tabular-nums">{models.length} model{models.length === 1 ? "" : "s"}</span></div>
                    <div
                      ref={modelList}
                      role="group"
                      aria-label={`${selected?.name ?? "Provider"} models`}
                      onKeyDown={moveFocus}
                      className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1.5 pb-2"
                    >
                      {models.map((m) => (
                        <PickerHint key={m.id} text={m.description ? `${m.name} — ${m.description}` : m.name}>
                          <button
                            type="button"
                            aria-pressed={provider === browse && model === m.id}
                            disabled={disabled || !!blockedReason}
                            onClick={() => {
                              if (disabled || blockedReason) return;
                              onSelect(browse, m.id);
                              setOpen(false);
                            }}
                            className={cn(
                              "flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                              provider === browse && model === m.id && "bg-muted/70 font-medium",
                            )}
                          >
                            <span className="min-w-0 flex-1"><span className="block truncate text-[13px]">{m.name}</span>{m.description && <span className="mt-0.5 line-clamp-2 text-[11px] font-normal leading-4 text-muted-foreground">{m.description}</span>}</span>
                            {provider === browse && model === m.id && (
                              <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                            )}
                          </button>
                        </PickerHint>
                      ))}
                      {!models.length && (
                        <p role="status" className="px-2.5 py-3 text-xs leading-relaxed text-muted-foreground">
                          {query ? "No matching models." : selected?.error ?? (browse === "ollama"
                            ? "No local coding models found. Download a model with tool support using ollama pull qwen3.5:4b, then refresh."
                            : "No models available for this provider yet.")}
                        </p>
                      )}
                    </div>
                    {refreshError && <p role="alert" className="shrink-0 border-t border-border/60 px-3 py-2 text-xs text-destructive">{refreshError}</p>}
                    {browse === "ollama" && (
                      <details className="shrink-0 border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
                        <summary className="cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {refreshing ? "Checking Ollama…" : selected?.error ? "Ollama unavailable" : "Runs locally"}
                        </summary>
                        <p className="pt-2 leading-relaxed">Set Ollama’s context length to at least 64k for coding. Local Auto accepts edits and asks before shell commands.</p>
                      </details>
                    )}
                    {busy && <p role="status" className="shrink-0 border-t border-border/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">{blockedReason ?? "Model changes apply to the next turn."}</p>}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
            <Popover.Root open={open && panel === "reasoning"} onOpenChange={(value) => setPanel(value ? "reasoning" : null)}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Reasoning"
                  ref={reasoningControl}
                  disabled={!efforts?.length || !onEffortChange}
                  title={!efforts?.length ? "This model does not offer reasoning levels." : undefined}
                  onMouseEnter={() => { if (efforts?.length && onEffortChange) hoverPanel("reasoning"); }}
                  onMouseLeave={cancelPanelHover}
                  onClick={(event) => { event.preventDefault(); showPanel("reasoning", false); }}
                  onKeyDown={(event) => { if (event.key === "ArrowRight") { event.preventDefault(); showPanel("reasoning", false); } }}
                  className={cn("flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40", panel === "reasoning" && "bg-muted")}
                >
                  <Brain aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><span>Reasoning</span>
                  <span className="ml-auto text-xs text-muted-foreground">{efforts?.length ? effortLabel(effort ?? "default") : "Unavailable"}</span>
                  <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  aria-label="Reasoning effort"
                  onMouseEnter={cancelPanelHover}
                  side="right"
                  align="start"
                  sideOffset={6}
                  collisionPadding={{ top: 12, right: 12, bottom: 24, left: 12 }}
                  onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    if (!pointerOpened.current) reasoningList.current?.querySelector("button")?.focus();
                  }}
                  onCloseAutoFocus={(event) => { if (pointerOpened.current) event.preventDefault(); }}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowLeft") return;
                    event.preventDefault();
                    setPanel(null);
                    reasoningControl.current?.focus();
                  }}
                  className="hive-picker-card z-50 w-48 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl bg-popover p-1.5 text-popover-foreground outline-none"
                  style={{ maxHeight: "var(--radix-popover-content-available-height)" }}
                >
                  <div ref={reasoningList} role="group" aria-label="Reasoning levels" onKeyDown={moveFocus}>
                    {efforts?.map((value) => (
                      <PickerHint key={value} text={effortDescriptions[value] ?? effortLabel(value)}>
                        <button
                          type="button"
                          aria-pressed={effort === value}
                          disabled={disabled || !onEffortChange}
                          onClick={() => {
                            if (disabled) return;
                            onEffortChange?.(value);
                            setOpen(false);
                          }}
                          className={cn("flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40", effort === value && "bg-muted font-medium")}
                        >
                          <span className="flex-1">{effortLabel(value)}</span>
                          {effort === value && <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />}
                        </button>
                      </PickerHint>
                    ))}
                  </div>
                  {busy && <p className="border-t border-border/60 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">Changes apply to the next turn.</p>}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Tooltip.Provider>
  );
}

// Arrow keys scan a group; Tab still reaches every control without a custom focus trap.
function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
    : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

function PickerHint({ text, side = "right", children }: { text: string; side?: "left" | "right"; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={8} collisionPadding={12}
          className="z-50 max-w-64 rounded-md bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-md ring-1 ring-foreground/10">
          {text}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
