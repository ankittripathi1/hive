import { useEffect, useState } from "react";
import { onSkillsChanged, rpc } from "../rpc";
import type { CatalogSkill, SkillState } from "../../shared/skills";

// The SKILL.md skills Hive found, grouped by the folder they came from.
// Each row has an On/Off switch. Off hides the skill from new sessions.
export function CatalogSkills() {
  const [skills, setSkills] = useState<CatalogSkill[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const reload = () => {
      void rpc.request.listCatalogSkills({})
        .then((items) => { if (active) setSkills(items); })
        .catch(() => { if (active) setError("Couldn’t load your skills. Try again."); });
    };
    const unsubscribe = onSkillsChanged(reload);
    reload();
    return () => { active = false; unsubscribe(); };
  }, []);

  async function setState(name: string, state: SkillState) {
    setError("");
    try { setSkills(await rpc.request.setSkillState({ name, state })); }
    catch { setError(`Couldn’t change ${name}. Try again.`); }
  }

  const groups = new Map<string, CatalogSkill[]>();
  for (const skill of skills ?? []) groups.set(skill.source, [...(groups.get(skill.source) ?? []), skill]);
  return (
    <div className="space-y-4">
      <p className="max-w-xl text-sm text-muted-foreground">
        Skills that are off are hidden from new sessions, so they don’t fill the agent’s context. Your skill files are not changed.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!skills ? <p role="status" className="text-sm text-muted-foreground">Loading skills…</p> : !skills.length ? (
        <p className="text-sm text-muted-foreground">No skills found in ~/.claude/skills, ~/.agents/skills or your projects.</p>
      ) : [...groups].map(([source, items]) => (
        <section key={source} aria-label={source}>
          <h3 className="mb-1 truncate font-mono text-xs text-muted-foreground" title={source}>{source.replace(/^\/Users\/[^/]+/, "~")}</h3>
          <ul className="divide-y rounded-md border">
            {items.map((skill) => (
              <li key={skill.name} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{skill.name}</span>
                  {skill.error
                    ? <span className="block truncate text-xs text-destructive" title={skill.error}>{skill.error}</span>
                    : <span className="block truncate text-xs text-muted-foreground" title={skill.description}>{skill.description}</span>}
                </div>
                <input type="checkbox" role="switch" aria-label={`${skill.name} on`} checked={skill.state === "on"}
                  onChange={(e) => void setState(skill.name, e.target.checked ? "on" : "off")} className="size-4 shrink-0 accent-primary" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
