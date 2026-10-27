import { createPortal } from "react-dom";
import { useEffect, useId, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  FolderOpen,
  Mic,
  Monitor,
  Moon,
  Palette,
  Sun,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { cn } from "@/shared/utils";
import {
  AUTO_COMPACT_MAX,
  AUTO_COMPACT_MIN,
  AUTO_SETTLE_MAX_HOURS,
  AUTO_SETTLE_MIN_HOURS,
  type Config,
  type SettingsChange,
  type Theme,
  type UiFont,
  UI_FONTS,
  UI_SIZES,
} from "@shared/config";
import { paletteFor, PALETTES } from "@shared/themes";
import {
  ACCESS_LABELS,
  type Access,
  type ProviderInfo,
} from "@shared/bee";
import { rpc } from "@/rpc";
import { DictationSettings } from "@/features/dictation/DictationSettings";
import { SkillsSettings } from "./SkillsSettings";

type Props = {
  settings: Config;
  providers: ProviderInfo[];
  onSave: (change: SettingsChange) => Promise<void>;
  onBack: () => void;
  toolbar: HTMLDivElement | null;
  collapsed: boolean;
  initialSection?: string; // the section shown first, like "dictation"
};
const themes = [
  { value: "light", label: "Light", description: "Cream & beeswax", icon: Sun },
  {
    value: "dark",
    label: "Dark",
    description: "Neutral black & soft gray",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow your device",
    icon: Monitor,
  },
] satisfies {
  value: Theme;
  label: string;
  description: string;
  icon: typeof Sun;
}[];

// Appearance applies immediately. Session and workspace defaults stay in a draft
// across tabs until Save, so navigating never silently discards edits.
export function SettingsPage({
  settings,
  providers,
  onSave,
  onBack,
  toolbar,
  collapsed,
  initialSection = "appearance",
}: Props) {
  const [section, setSection] = useState(initialSection);
  const [navWidth] = useState(() => {
    const saved = Number(localStorage.getItem("hive.navWidth"));
    return Number.isFinite(saved) && saved >= 176 && saved <= 288 ? saved : 192;
  });
  useEffect(() => setSection(initialSection), [initialSection]);
  const [draft, setDraft] = useState<SettingsChange>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = { ...settings, ...draft };
  const claudeModels = providers.find((p) => p.id === "claude")?.models ?? [];
  function change<K extends keyof SettingsChange>(
    key: K,
    next: SettingsChange[K],
  ) {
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
    const settleAfter = change.autoSettleHours;
    if (
      settleAfter != null &&
      !(settleAfter >= AUTO_SETTLE_MIN_HOURS && settleAfter <= AUTO_SETTLE_MAX_HOURS)
    ) {
      setError("Settle idle sessions after 1 hour to 90 days.");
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
    <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {toolbar &&
        createPortal(
          <div className="flex min-w-0 items-center gap-2 px-2 text-sm">
            <span className="text-muted-foreground">Settings</span>
            <span aria-hidden="true" className="text-muted-foreground/50">
              /
            </span>
            <span className="font-medium capitalize">{section}</span>
          </div>,
          toolbar,
        )}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <nav
          aria-label="Settings sections"
          style={
            {
              "--settings-nav-width": `${collapsed ? 56 : navWidth}px`,
            } as React.CSSProperties
          }
          className="bg-sidebar flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:border-r sm:border-b-0 sm:w-[var(--settings-nav-width)] sm:flex-col sm:pt-3"
        >
          {!collapsed && (
            <p className="hidden px-3 pb-2 text-xs font-medium text-muted-foreground sm:block">
              App
            </p>
          )}
          {[
            { id: "appearance", label: "Appearance", icon: Palette },
            { id: "sessions", label: "Sessions", icon: Bot },
            { id: "workspace", label: "Workspace", icon: FolderOpen },
            { id: "skills", label: "Skills", icon: BookOpen },
            { id: "dictation", label: "Dictation", icon: Mic },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              title={collapsed ? label : undefined}
              aria-label={label}
              aria-current={section === id ? "page" : undefined}
              onClick={() => setSection(id)}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm whitespace-nowrap outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring",
                collapsed && "sm:justify-center sm:px-0",
                section === id
                  ? "bg-secondary font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className={collapsed ? "sm:hidden" : undefined}>
                {label}
              </span>
            </button>
          ))}
          <Button
            variant="ghost"
            onClick={onBack}
            title="Back to workspace"
            aria-label="Back to workspace"
            className={cn(
              "mt-auto w-full min-w-0 justify-start gap-2 px-3 text-muted-foreground",
              collapsed && "sm:justify-center sm:px-0",
            )}
          >
            <ArrowLeft />
            <span className={cn("min-w-0 truncate", collapsed && "sm:hidden")}>
              Back to workspace
            </span>
          </Button>
        </nav>
        <div className="hive-surface min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="hive-settings mx-auto w-full max-w-5xl px-4 py-6 lg:px-8">
            <h1 className="font-heading text-2xl font-medium capitalize">
              {section}
            </h1>
            <p className="mt-2 mb-9 text-sm text-muted-foreground">
              {
                {
                  appearance:
                    "Theme, palettes, and text size. Make Hive feel like yours.",
                  sessions:
                    "Models, permissions, and context for new sessions.",
                  workspace: "Project folders, notes, docs, and your editor.",
                  skills: "Manage the skills available to your coding agents.",
                  dictation: "Speech models, shortcuts, and your dictionary.",
                }[section]
              }
            </p>
            <fieldset disabled={busy} className="min-w-0">
              <div hidden={section !== "appearance"}>
                <Section
                  title="Theme"
                  hint="Choose a mood for your hive. Changes apply immediately."
                >
                  <Field
                    label="Theme mode"
                    hint="Follow your device, or choose a light or dark appearance."
                  >
                    {(id, hint) => (
                      <div
                        role="group"
                        aria-label="Theme mode"
                        aria-describedby={hint}
                        className="inline-flex max-w-full flex-wrap rounded-lg border bg-secondary/30 p-1"
                      >
                        {themes.map(({ value, label, icon: Icon }, index) => (
                          <button
                            key={value}
                            id={index === 0 ? id : undefined}
                            aria-pressed={settings.theme === value}
                            onClick={() => save({ theme: value }, true)}
                            className={cn(
                              "flex items-center gap-2 rounded-md px-4 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              settings.theme === value
                                ? "bg-background font-medium shadow-sm"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <Icon className="size-4" />
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </Field>
                  <>
                    {(["light", "dark"] as const).map((mode) => (
                      <Field
                        key={mode}
                        label={
                          mode === "light" ? "Light palette" : "Dark palette"
                        }
                        hint={`Used in ${mode} mode.`}
                      >
                        {(id, hint) => (
                          <PalettePicker
                            mode={mode}
                            selected={
                              paletteFor(mode, settings[`${mode}Theme`]).id
                            }
                            id={id}
                            hint={hint}
                            onSelect={(id) =>
                              save({ [`${mode}Theme`]: id }, true)
                            }
                          />
                        )}
                      </Field>
                    ))}
                  </>
                </Section>
                <div className="mt-8">
                  <Section
                    title="Surfaces"
                    hint="Neutral colors and optional desktop translucency. Text and controls stay opaque."
                  >
                    <Field
                      label="Background opacity"
                      hint="100% is solid. Lower values reveal the desktop on macOS."
                    >
                      {(id, hint) => (
                        <OpacityControl
                          id={id}
                          hint={hint}
                          value={settings.windowOpacity ?? 100}
                          onSave={(windowOpacity) =>
                            save({ windowOpacity }, true)
                          }
                        />
                      )}
                    </Field>
                    <Field
                      label="Desktop blur blend"
                      hint="0% is clear; 100% uses the full macOS frosted material. Lower background opacity to see it. This adjusts the blend, not the blur radius."
                    >
                      {(id, hint) => (
                        <OpacityControl
                          id={id}
                          hint={hint}
                          value={
                            settings.windowBlur === false
                              ? 0
                              : (settings.windowBlurAmount ?? 100)
                          }
                          onSave={(windowBlurAmount) =>
                            save(
                              {
                                windowBlurAmount,
                                windowBlur: windowBlurAmount > 0,
                              },
                              true,
                            )
                          }
                        />
                      )}
                    </Field>
                  </Section>
                </div>
                <div className="mt-8">
                  <Section
                    title="Text"
                    hint="The font and size of all text in Hive. Code keeps its monospace font."
                  >
                    <>
                      <Field
                        label="Font"
                        hint="Built into macOS, or bundled with Hive."
                      >
                        {(id, hint) => (
                          <Select
                            value={settings.uiFont ?? "manrope"}
                            onValueChange={(v: UiFont) =>
                              save({ uiFont: v }, true)
                            }
                          >
                            <SelectTrigger
                              id={id}
                              aria-describedby={hint}
                              className="w-full"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(Object.keys(UI_FONTS) as UiFont[]).map((f) => (
                                <SelectItem
                                  key={f}
                                  value={f}
                                  style={{ fontFamily: UI_FONTS[f].stack }}
                                >
                                  {UI_FONTS[f].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </Field>
                      <Field
                        label="Size"
                        hint="Spacing grows and shrinks with the text."
                      >
                        {(id, hint) => (
                          <Select
                            value={String(settings.uiSize ?? 100)}
                            onValueChange={(v) =>
                              save({ uiSize: Number(v) }, true)
                            }
                          >
                            <SelectTrigger
                              id={id}
                              aria-describedby={hint}
                              className="w-full"
                            >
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
                    </>
                  </Section>
                </div>
              </div>
              <div hidden={section !== "sessions"} className="space-y-6">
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
                        <SelectTrigger
                          id={id}
                          aria-describedby={hint}
                          className="w-full"
                        >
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
                        onValueChange={(v: Access) =>
                          change("defaultAccess", v)
                        }
                      >
                        <SelectTrigger
                          id={id}
                          aria-describedby={hint}
                          className="w-full"
                        >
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
                          onChange={(e) =>
                            change(
                              "autoCompactTokens",
                              Number(e.target.value) * 1000,
                            )
                          }
                        />
                        <span className="text-sm text-muted-foreground">
                          k tokens
                        </span>
                      </div>
                    )}
                  </Field>
                  <Field
                    label="Settle idle sessions after"
                    hint="Sessions with no activity for this long move to the folded Settled group in the sidebar. Pinned sessions and ones that are working or waiting for you stay. A new message brings a session back. 1 hour to 90 days."
                  >
                    {(id, hint) => (
                      <AutoSettleInput
                        id={id}
                        hint={hint}
                        hours={value.autoSettleHours}
                        onChange={(hours) => change("autoSettleHours", hours)}
                      />
                    )}
                  </Field>
                  <Field
                    label="Notify me"
                    hint="Show a macOS notice when a session finishes, needs your answer, or fails. Hive skips the session you are looking at."
                  >
                    {(id, hint) => (
                      <input
                        id={id}
                        type="checkbox"
                        role="switch"
                        aria-describedby={hint}
                        checked={settings.notifications ?? true}
                        onChange={(e) => void save({ notifications: e.target.checked }, true)}
                        className="size-4 accent-primary"
                      />
                    )}
                  </Field>
                </Section>
              </div>
              <div hidden={section !== "workspace"} className="space-y-6">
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
                        className="w-full font-mono"
                        value={value.editor}
                        onChange={(e) => change("editor", e.target.value)}
                      />
                    )}
                  </Field>
                </Section>
              </div>
              <div hidden={section !== "skills"}>
                <SkillsSettings
                  autoLearn={settings.autoLearnSkills ?? true}
                  onAutoLearn={(enabled) =>
                    save({ autoLearnSkills: enabled }, true)
                  }
                />
              </div>
              <div hidden={section !== "dictation"}>
                <DictationSettings
                  settings={settings}
                  onSave={(change) => save(change, true)}
                />
              </div>
            </fieldset>
            <div aria-live="polite" className="mt-7 flex items-center gap-3">
              {Object.keys(draft).length > 0 && (
                <Button disabled={busy} onClick={() => save(draft)}>
                  {busy ? "Saving…" : "Save settings"}
                </Button>
              )}
              <span className="sr-only">{saved ? "Changes saved." : ""}</span>
              <span
                aria-hidden="true"
                data-visible={saved}
                className="hive-save-feedback text-sm text-muted-foreground"
              >
                Changes saved.
              </span>
              {error && (
                <span role="alert" className="text-sm text-destructive">
                  {error}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
// A compact chooser retains the palette colours without permanent preview cards.
function PalettePicker({
  mode,
  selected,
  id,
  hint,
  onSelect,
}: {
  mode: "light" | "dark";
  selected: string;
  id: string;
  hint: string;
  onSelect: (id: string) => void;
}) {
  return (
    <Select value={selected} onValueChange={onSelect}>
      <SelectTrigger id={id} aria-describedby={hint} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PALETTES.filter((p) => p.mode === mode).map((palette) => (
          <SelectItem key={palette.id} value={palette.id}>
            <span
              aria-hidden="true"
              className="inline-flex overflow-hidden rounded border"
            >
              {palette.swatch.map((color, i) => (
                <span
                  key={i}
                  className="h-4 w-3"
                  style={{ background: color }}
                />
              ))}
            </span>
            {palette.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-medium">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="hive-settings-group overflow-hidden rounded-xl border bg-card/40">
        {children}
      </div>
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
    <div className="hive-settings-row">
      <div>
        <label
          id={`${id}-label`}
          htmlFor={id}
          className="block text-sm font-medium"
        >
          {label}
        </label>
        <p
          id={`${id}-hint`}
          className="mt-1 text-xs leading-relaxed text-muted-foreground"
        >
          {hint}
        </p>
      </div>
      <div className="min-w-0">{children(id, `${id}-hint`)}</div>
    </div>
  );
}
function OpacityControl({
  id,
  hint,
  value,
  onSave,
}: {
  id: string;
  hint: string;
  value: number;
  onSave: (value: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  function commit() {
    if (draft !== value) void onSave(draft);
  }
  return (
    <div className="flex items-center gap-4">
      <input
        id={id}
        aria-describedby={hint}
        type="range"
        min={0}
        max={100}
        step={1}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="min-w-0 flex-1 accent-primary"
      />
      <div className="flex shrink-0 items-center gap-1 text-sm">
        <input
          aria-labelledby={`${id}-label`}
          aria-describedby={hint}
          type="number"
          min={0}
          max={100}
          step={1}
          value={draft}
          onChange={(e) =>
            setDraft(Math.min(100, Math.max(0, Number(e.target.value))))
          }
          onBlur={commit}
          onKeyUp={(e) => {
            if (e.key === "Enter") commit();
          }}
          className="w-16 rounded-md border bg-background px-2 py-1 tabular-nums"
        />
        %
      </div>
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
            <Button
              variant="outline"
              aria-label={`Choose ${label.toLowerCase()}`}
              onClick={pick}
            >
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

type SettleUnit = "hours" | "days" | "off";
const UNIT_HOURS = { hours: 1, days: 24 } as const;

// The idle time before a session settles: a number in hours or days, or off.
// `hours` null means off. The unit is kept here, so typing 48 hours doesn't
// turn into 2 days while you type.
function AutoSettleInput({ id, hint, hours, onChange }: {
  id: string;
  hint: string;
  hours: number | null;
  onChange: (hours: number | null) => void;
}) {
  const [unit, setUnit] = useState<SettleUnit>(
    hours === null ? "off" : hours % 24 === 0 ? "days" : "hours",
  );
  function pickUnit(next: SettleUnit) {
    setUnit(next);
    if (next === "off") return onChange(null);
    const size = UNIT_HOURS[next];
    onChange(Math.max(1, Math.round((hours ?? 72) / size)) * size);
  }
  return (
    <div className="flex items-center gap-2">
      {unit !== "off" && (
        <Input
          id={id}
          aria-describedby={hint}
          type="number"
          min={1}
          max={unit === "days" ? AUTO_SETTLE_MAX_HOURS / 24 : AUTO_SETTLE_MAX_HOURS}
          step={1}
          className="w-28 font-mono"
          value={hours === null ? "" : hours / UNIT_HOURS[unit]}
          onChange={(e) => onChange(Number(e.target.value) * UNIT_HOURS[unit])}
        />
      )}
      <Select value={unit} onValueChange={(next: SettleUnit) => pickUnit(next)}>
        <SelectTrigger
          id={unit === "off" ? id : undefined}
          aria-label="Unit"
          aria-describedby={hint}
          className="w-28"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="hours">hours</SelectItem>
          <SelectItem value="days">days</SelectItem>
          <SelectItem value="off">Never</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
