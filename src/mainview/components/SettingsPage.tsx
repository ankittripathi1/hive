import { useId, useState } from "react";
import { ArrowLeft, FolderOpen, Monitor, Moon, Sun } from "lucide-react";
import { Tabs } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  AUTO_COMPACT_MAX,
  AUTO_COMPACT_MIN,
  type Config,
  type SettingsChange,
  type Theme,
  type UiFont,
  UI_FONTS,
  UI_SIZES,
} from "../../shared/config";
import { paletteFor, PALETTES } from "../../shared/themes";
import { ACCESS_LABELS, type Access, type ProviderInfo } from "../../shared/bee";
import { rpc } from "../rpc";

type Props = {
  settings: Config;
  providers: ProviderInfo[];
  onSave: (change: SettingsChange) => Promise<void>;
  onBack: () => void;
};
const themes = [
  { value: "light", label: "Light", description: "Cream & beeswax", icon: Sun },
  { value: "dark", label: "Dark", description: "Charcoal & honey", icon: Moon },
  { value: "system", label: "System", description: "Follow your device", icon: Monitor },
] satisfies { value: Theme; label: string; description: string; icon: typeof Sun }[];

// Appearance applies immediately. Session and workspace defaults stay in a draft
// across tabs until Save, so navigating never silently discards edits.
export function SettingsPage({ settings, providers, onSave, onBack }: Props) {
  const [draft, setDraft] = useState<SettingsChange>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = { ...settings, ...draft };
  const claudeModels = providers.find((p) => p.id === "claude")?.models ?? [];
  function change<K extends keyof SettingsChange>(key: K, next: SettingsChange[K]) {
    setDraft((d) => ({ ...d, [key]: next }));
    setSaved(false);
  }
  async function save(change: SettingsChange, appearance = false) {
    const compactAt = change.autoCompactTokens;
    if (
      compactAt !== undefined &&
      !(compactAt >= AUTO_COMPACT_MIN && compactAt <= AUTO_COMPACT_MAX)
    ) {
      setError("Compact context at must be between 100k and 1000k tokens.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await onSave(change);
      if (!appearance) {
        setDraft({});
        setSaved(true);
      }
    } catch {
      setError("Couldn’t save settings. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="relative min-w-0 flex-1 overflow-y-auto">
      <header className="electrobun-webkit-app-region-drag flex h-11 items-center border-b px-6 text-sm font-medium">
        <Button
          variant="ghost"
          size="sm"
          className="electrobun-webkit-app-region-no-drag mr-3"
          onClick={onBack}
        >
          <ArrowLeft /> Back
        </Button>
        Settings
      </header>
      <div className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="font-heading text-3xl font-medium">Make Hive yours</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your space, your tools, your way of working.
        </p>
        <fieldset disabled={busy} className="min-w-0">
          <Tabs.Root defaultValue="appearance" className="mt-7">
            <Tabs.List aria-label="Settings sections" className="mb-7 flex gap-1 border-b pb-2">
              {["appearance", "sessions", "workspace"].map((tab) => (
                <Tabs.Trigger
                  key={tab}
                  value={tab}
                  className="rounded-md px-4 py-2 text-sm capitalize text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-secondary data-[state=active]:text-foreground"
                >
                  {tab}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content value="appearance" className="outline-none">
              <Section title="Theme" hint="Choose a mood for your hive. Changes apply immediately.">
                <div role="group" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
                  {themes.map(({ value, label, description, icon: Icon }) => {
                    const selected = (settings.theme ?? "light") === value;
                    return (
                      <button
                        key={value}
                        aria-pressed={selected}
                        disabled={busy}
                        onClick={() => save({ theme: value }, true)}
                        className={cn(
                          "rounded-xl border bg-card p-4 text-left outline-none hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                          selected && "border-primary ring-1 ring-primary",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="mb-4 flex h-16 items-center justify-center rounded-lg border border-border bg-secondary text-primary"
                          style={
                            value === "system"
                              ? undefined
                              : (([bg, , accent]) => ({ background: bg, color: accent }))(
                                  paletteFor(value, settings[`${value}Theme`]).swatch,
                                )
                          }
                        >
                          <Icon className="size-6" />
                        </span>
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Section>
              <div className="mt-8 space-y-8">
                {(["light", "dark"] as const).map((mode) => (
                  <Section
                    key={mode}
                    title={mode === "light" ? "Light palette" : "Dark palette"}
                    hint={`Colors Hive uses in ${mode} mode.`}
                  >
                    <PaletteGrid
                      mode={mode}
                      selected={paletteFor(mode, settings[`${mode}Theme`]).id}
                      disabled={busy}
                      onSelect={(id) => save({ [`${mode}Theme`]: id }, true)}
                    />
                  </Section>
                ))}
              </div>
              <div className="mt-8">
                <Section title="Text" hint="The font and size of all text in Hive. Code keeps its monospace font.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Font" hint="Built into macOS, or bundled with Hive.">
                      {(id, hint) => (
                        <Select value={settings.uiFont ?? "system"} onValueChange={(v: UiFont) => save({ uiFont: v }, true)}>
                          <SelectTrigger id={id} aria-describedby={hint} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(UI_FONTS) as UiFont[]).map((f) => (
                              <SelectItem key={f} value={f} style={{ fontFamily: UI_FONTS[f].stack }}>
                                {UI_FONTS[f].label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                    <Field label="Size" hint="Spacing grows and shrinks with the text.">
                      {(id, hint) => (
                        <Select value={String(settings.uiSize ?? 100)} onValueChange={(v) => save({ uiSize: Number(v) }, true)}>
                          <SelectTrigger id={id} aria-describedby={hint} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {UI_SIZES.map((size) => (
                              <SelectItem key={size} value={String(size)}>
                                {size === 100 ? "100% (default)" : `${size}%`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  </div>
                </Section>
              </div>
            </Tabs.Content>
            <Tabs.Content value="sessions" className="space-y-6 outline-none">
              <Section
                title="Session defaults"
                hint="A starting point for new sessions and Queen Bee."
              >
                <Field
                  label="Default Claude model"
                  hint="Choose the model used for new Claude sessions."
                >
                  {(id, hint) => (
                    <Select
                      value={value.defaultModel}
                      onValueChange={(v) => change("defaultModel", v)}
                    >
                      <SelectTrigger id={id} aria-describedby={hint} className="w-full sm:w-72">
                        <SelectValue placeholder="Loading models…" />
                      </SelectTrigger>
                      <SelectContent>
                        {claudeModels.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field
                  label="Default permissions"
                  hint="What sessions may do without asking. You can change this per session."
                >
                  {(id, hint) => (
                    <Select
                      value={value.defaultAccess}
                      onValueChange={(v: Access) => change("defaultAccess", v)}
                    >
                      <SelectTrigger id={id} aria-describedby={hint} className="w-full sm:w-72">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(ACCESS_LABELS) as Access[]).map((a) => (
                          <SelectItem key={a} value={a}>
                            {ACCESS_LABELS[a]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field
                  label="Compact context at"
                  hint="Sessions summarize their history when the context reaches this size. Smaller uses fewer tokens per message; larger keeps more detail. 100k to 1000k. Applies to sessions started after you save."
                >
                  {(id, hint) => (
                    <div className="flex items-center gap-2">
                      <Input
                        id={id}
                        aria-describedby={hint}
                        type="number"
                        min={AUTO_COMPACT_MIN / 1000}
                        max={AUTO_COMPACT_MAX / 1000}
                        step={10}
                        className="w-28 font-mono"
                        value={Math.round(value.autoCompactTokens / 1000)}
                        onChange={(e) => change("autoCompactTokens", Number(e.target.value) * 1000)}
                      />
                      <span className="text-sm text-muted-foreground">k tokens</span>
                    </div>
                  )}
                </Field>
              </Section>
            </Tabs.Content>
            <Tabs.Content value="workspace" className="space-y-6 outline-none">
              <Section
                title="Folders & tools"
                hint="Where Hive keeps your work and how you open it."
              >
                <FolderField
                  label="Projects folder"
                  hint="Where Queen Bee looks for projects and creates new ones."
                  value={value.projectsDir}
                  onChange={(v) => change("projectsDir", v)}
                />
                <FolderField
                  label="Notes folder"
                  hint="Markdown notes written by you, Queen Bee and worker bees."
                  value={value.notesDir}
                  onChange={(v) => change("notesDir", v)}
                />
                <FolderField
                  label="Docs folder"
                  hint="Longer documents and reference material."
                  value={value.docsDir}
                  onChange={(v) => change("docsDir", v)}
                />
                <Field
                  label="Editor command"
                  hint="Open files with an editor such as “zed”, “code” or “cursor”."
                >
                  {(id, hint) => (
                    <Input
                      id={id}
                      aria-describedby={hint}
                      className="w-full font-mono sm:w-72"
                      value={value.editor}
                      onChange={(e) => change("editor", e.target.value)}
                    />
                  )}
                </Field>
              </Section>
            </Tabs.Content>
          </Tabs.Root>
        </fieldset>
        <div aria-live="polite" className="mt-7 flex items-center gap-3">
          {Object.keys(draft).length > 0 && (
            <Button disabled={busy} onClick={() => save(draft)}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          )}
          <span className="sr-only">{saved ? "Changes saved." : ""}</span>
          <span aria-hidden="true" data-visible={saved} className="hive-save-feedback text-sm text-muted-foreground">Changes saved.</span>
          {error && (
            <span role="alert" className="text-sm text-destructive">
              {error}
            </span>
          )}
        </div>
      </div>
    </main>
  );
}
// The palettes for one mode, each drawn in its own colors.
function PaletteGrid({
  mode,
  selected,
  disabled,
  onSelect,
}: {
  mode: "light" | "dark";
  selected: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`${mode} palette`}
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      {PALETTES.filter((p) => p.mode === mode).map(({ id, name, swatch: [bg, fg, accent] }) => (
        <button
          key={id}
          aria-pressed={selected === id}
          disabled={disabled}
          onClick={() => onSelect(id)}
          className={cn(
            "rounded-xl border p-1.5 text-left outline-none hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
            selected === id && "border-primary ring-1 ring-primary",
          )}
        >
          <span
            aria-hidden="true"
            className="flex h-14 flex-col justify-between rounded-lg p-2.5"
            style={{ background: bg }}
          >
            <span className="h-1.5 w-3/4 rounded-full" style={{ background: fg, opacity: 0.8 }} />
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1/2 rounded-full" style={{ background: fg, opacity: 0.35 }} />
              <span className="ml-auto size-3 rounded-full" style={{ background: accent }} />
            </span>
          </span>
          <span className="block px-1 pt-1.5 pb-0.5 text-xs font-medium">{name}</span>
        </button>
      ))}
    </div>
  );
}
function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base font-medium">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}
function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: (id: string, hintId: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
      {children(id, `${id}-hint`)}
    </div>
  );
}
function FolderField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [error, setError] = useState("");
  async function pick() {
    setError("");
    try {
      const path = await rpc.request.pickFolder({ startIn: value });
      if (path) onChange(path);
    } catch {
      setError("Couldn’t open the folder picker. You can enter a path above.");
    }
  }
  return (
    <Field label={label} hint={hint}>
      {(id, hintId) => (
        <>
          <div className="flex gap-2">
            <Input
              id={id}
              aria-describedby={hintId}
              className="min-w-0 flex-1 font-mono"
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
            <Button variant="outline" aria-label={`Choose ${label.toLowerCase()}`} onClick={pick}>
              <FolderOpen />
              <span className="hidden sm:inline">Choose</span>
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </Field>
  );
}
