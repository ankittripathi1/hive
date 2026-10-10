import { useEffect, useId, useState } from "react";
import { BookOpen, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { onSkillsChanged, rpc } from "../rpc";
import type { HiveSkill, SkillEdit } from "../../shared/skills";

function editOf(skill: HiveSkill): SkillEdit {
  return { name: skill.name, description: skill.description, tags: skill.tags, content: skill.content, status: skill.status };
}

export function SkillsSettings({ autoLearn, onAutoLearn }: {
  autoLearn: boolean; onAutoLearn: (enabled: boolean) => Promise<void>;
}) {
  const prefix = useId();
  const [skills, setSkills] = useState<HiveSkill[]>([]);
  const [selected, setSelected] = useState<HiveSkill | null>(null);
  const [draft, setDraft] = useState<SkillEdit | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const dirty = selected && draft ? JSON.stringify(editOf(selected)) !== JSON.stringify(draft) : false;

  async function refresh() {
    setError("");
    try { setSkills(await rpc.request.listSkills({})); }
    catch { setError("Couldn’t load your skills. Try refreshing."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    const reload = () => {
      void rpc.request.listSkills({}).then((items) => { if (active) setSkills(items); })
        .catch(() => { if (active) setError("Couldn’t load your skills. Try refreshing."); })
        .finally(() => { if (active) setLoading(false); });
    };
    const unsubscribe = onSkillsChanged(reload);
    reload();
    return () => { active = false; unsubscribe(); };
  }, []);

  function choose(skill: HiveSkill) {
    if (dirty && skill.id !== selected?.id) return;
    setSelected(skill); setDraft(editOf(skill)); setTagsText(skill.tags.join(", ")); setError(""); setFeedback("");
  }
  function change<K extends keyof SkillEdit>(key: K, value: SkillEdit[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : null);
    setFeedback("");
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !draft) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      const saved = await rpc.request.saveSkill({ id: selected.id, edit: draft });
      setSelected(saved); setDraft(editOf(saved)); setTagsText(saved.tags.join(", "));
      setFeedback("Skill saved. Your edits take priority over automatic updates.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn’t save this skill. Please try again."); }
    finally { setSaving(false); }
  }
  const visible = skills.filter((skill) => {
    const scope = skill.project ?? "general";
    return (filter === "all" || scope === filter) && `${skill.name} ${skill.description} ${skill.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase());
  });
  const projects = [...new Set(skills.flatMap((s) => s.project ? [s.project] : []))];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 border-b pb-5">
        <div>
          <h2 className="text-base font-medium">Learn from completed work</h2>
          <p id={`${prefix}-learning-hint`} className="mt-1 max-w-xl text-sm text-muted-foreground">
            Hive automatically creates and refines useful skills after verified work, using the session’s model. Skills are shared across providers.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Background learning uses an extra model turn. You can edit or disable any skill below.</p>
        </div>
        <input type="checkbox" role="switch" aria-label="Learn from completed work" aria-describedby={`${prefix}-learning-hint`}
          checked={autoLearn} onChange={(e) => void onAutoLearn(e.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input aria-label="Search skills" placeholder="Search skills…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>
        <select aria-label="Filter skills by project" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 max-w-48 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="all">All projects</option><option value="general">General skills</option>
          {projects.map((path) => <option key={path} value={path}>{path.split("/").at(-1)}</option>)}
        </select>
        <Button variant="ghost" size="icon" aria-label="Refresh skills" disabled={loading || saving} onClick={() => void refresh()}><RefreshCw className="size-4" /></Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading skills…</p> : !skills.length ? (
        <div className="rounded-lg border border-dashed p-6">
          <BookOpen aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
          <h2 className="text-sm font-medium">Your skills will appear here</h2>
          <p className="mt-1 text-sm text-muted-foreground">As bees complete tasks with useful verification, Hive saves reusable procedures here automatically.</p>
        </div>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="mb-2 text-xs text-muted-foreground">{visible.length} {visible.length === 1 ? "skill" : "skills"}</p>
            {dirty && <p role="status" className="mb-3 text-xs text-muted-foreground">Save or discard edits before choosing another skill.</p>}
            <ul aria-label="Saved skills" className="max-h-96 space-y-1 overflow-y-auto">
              {visible.map((skill) => (
                <li key={skill.id}>
                  <button aria-pressed={selected?.id === skill.id} disabled={saving || (!!dirty && selected?.id !== skill.id)} onClick={() => choose(skill)}
                    className={cn("w-full rounded-md px-3 py-2.5 text-left outline-none hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", selected?.id === skill.id && "bg-secondary")}>
                    <span className="block truncate text-sm font-medium" title={skill.name}>{skill.name}</span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground" title={skill.project ?? "General"}>{skill.project?.split("/").at(-1) ?? "General"} · {skill.status === "approved" ? "Enabled" : skill.status === "draft" ? "Draft" : "Disabled"}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!visible.length && <p className="text-sm text-muted-foreground">No matching skills.</p>}
          </div>
          {selected && draft ? (
            <form onSubmit={save} className="min-w-0 space-y-4 border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
              <fieldset disabled={saving} className="min-w-0 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-medium">Edit skill</h2>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.status === "approved"} onChange={(e) => change("status", e.target.checked ? "approved" : "retired")} className="accent-primary" />Enabled</label>
                </div>
                <label className="block space-y-1.5 text-sm"><span>Name</span><Input value={draft.name} maxLength={80} onChange={(e) => change("name", e.target.value)} required /><span className="block text-xs text-muted-foreground">Lowercase words separated by hyphens.</span></label>
                <label className="block space-y-1.5 text-sm"><span>When to use</span><Input value={draft.description} maxLength={300} onChange={(e) => change("description", e.target.value)} required /></label>
                <label className="block space-y-1.5 text-sm"><span>Tags</span><Input value={tagsText} onChange={(e) => { setTagsText(e.target.value); change("tags", e.target.value.split(",").map((t) => t.trim()).filter(Boolean)); }} /><span className="block text-xs text-muted-foreground">Separate tags with commas. Hive uses them to find relevant skills.</span></label>
                <label className="block space-y-1.5 text-sm"><span>Procedure</span><textarea value={draft.content} onChange={(e) => change("content", e.target.value)} maxLength={5000} rows={15} spellCheck={false} required
                  className="block w-full resize-y rounded-md border bg-background p-3 font-mono text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring" /><span className="block text-xs text-muted-foreground">Keep the When to use, Procedure, Pitfalls and Verification headings.</span></label>
                <div className="flex items-center gap-2">
                  <Button type="submit" disabled={!dirty}>{saving ? "Saving…" : "Save skill"}</Button>
                  {dirty && <Button type="button" variant="ghost" onClick={() => { setDraft(editOf(selected)); setTagsText(selected.tags.join(", ")); setError(""); setFeedback(""); }}>Discard edits</Button>}
                </div>
              </fieldset>
              <p role="status" className="text-xs text-muted-foreground">{feedback}</p>
              <details className="border-t pt-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring">Source and verification evidence</summary>
                <p className="mt-3 break-all">{selected.project ?? "General skill"} · {selected.source.provider} / {selected.source.model} · supplied {selected.uses} times</p>
                <p className="mt-1">Created {new Date(selected.createdAt).toLocaleDateString()}</p>
                {selected.source.evidence.map((e, index) => <div key={index} className="mt-3"><p>{e.name}</p><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-secondary/40 p-2">{e.output}</pre></div>)}
                {!selected.source.evidence.length && <p className="mt-2">No tool evidence recorded for this skill.</p>}
              </details>
            </form>
          ) : <p className="border-t pt-5 text-sm text-muted-foreground lg:border-t-0 lg:border-l lg:pl-5">Choose a skill to view and edit its procedure.</p>}
        </div>
      )}
    </div>
  );
}
