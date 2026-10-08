import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Config, SettingsChange } from "../../shared/config";
import { ACCESS_LABELS, type Access, type ProviderInfo } from "../../shared/bee";
import { rpc } from "../rpc";

type Props = {
  settings: Config;
  providers: ProviderInfo[];
  onSave: (change: SettingsChange) => Promise<void>;
};

// The settings form: Hive's folders, the editor command, and the defaults
// for new sessions. Changes are kept in a draft until Save.
export function SettingsPage({ settings, providers, onSave }: Props) {
  const [draft, setDraft] = useState<SettingsChange>({});
  const [saved, setSaved] = useState(false);
  const value = { ...settings, ...draft };
  const claudeModels = providers.find((p) => p.id === "claude")?.models ?? [];

  function change(key: keyof SettingsChange, next: string) {
    setDraft((d) => ({ ...d, [key]: next }));
    setSaved(false);
  }

  async function save() {
    await onSave(draft);
    setDraft({});
    setSaved(true);
  }

  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <header className="electrobun-webkit-app-region-drag flex h-11 items-center border-b px-6 text-sm font-medium">Settings</header>
      <div className="mx-auto max-w-2xl space-y-8 px-6 py-8">
        <Section title="Folders">
          <FolderField label="Projects folder" hint="Where the Queen looks for projects and creates new ones." value={value.projectsDir} onChange={(v) => change("projectsDir", v)} />
          <FolderField label="Notes folder" hint="Markdown notes written by you, the Queen and bees." value={value.notesDir} onChange={(v) => change("notesDir", v)} />
          <FolderField label="Docs folder" hint="Longer documents." value={value.docsDir} onChange={(v) => change("docsDir", v)} />
        </Section>

        <Section title="Sessions">
          <Field label="Default Claude model" hint="Used for new sessions and the Queen.">
            <Select value={value.defaultModel} onValueChange={(v) => change("defaultModel", v)}>
              <SelectTrigger className="w-60">
                <SelectValue placeholder="Loading models..." />
              </SelectTrigger>
              <SelectContent>
                {claudeModels.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Default permissions" hint="What new sessions may do without asking. You can change it per session.">
            <Select value={value.defaultAccess} onValueChange={(v) => change("defaultAccess", v)}>
              <SelectTrigger className="w-60">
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
          </Field>
          <Field label="Editor command" hint='Opens folders and files, like "zed", "code" or "cursor".'>
            <Input className="w-60 font-mono" value={value.editor} onChange={(e) => change("editor", e.target.value)} />
          </Field>
        </Section>

        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={Object.keys(draft).length === 0}>
            Save
          </Button>
          {saved && <span className="text-sm text-muted-foreground">Saved.</span>}
        </div>
      </div>
    </main>
  );
}

// A titled group of fields.
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-medium text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

// A label with a short hint above one input.
function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <div className="text-sm font-medium">{label}</div>
      <div className="text-xs text-muted-foreground">{hint}</div>
      {children}
    </label>
  );
}

type FolderFieldProps = { label: string; hint: string; value: string; onChange: (value: string) => void };

// A folder path you can type, or pick with the Mac folder picker.
function FolderField({ label, hint, value, onChange }: FolderFieldProps) {
  async function pick() {
    const path = await rpc.request.pickFolder({ startIn: value });
    if (path) onChange(path);
  }
  return (
    <Field label={label} hint={hint}>
      <div className="flex gap-2">
        <Input className="flex-1 font-mono" value={value} onChange={(e) => onChange(e.target.value)} />
        <Button variant="outline" onClick={pick}>
          <FolderOpen />
          Choose
        </Button>
      </div>
    </Field>
  );
}
