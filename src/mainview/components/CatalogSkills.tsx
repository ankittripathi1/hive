import { useEffect, useState } from "react";
import { onSkillsChanged, rpc } from "../rpc";
import { cn } from "@/lib/utils";
import type { CatalogSkill, SkillState } from "../../shared/skills";

const STATES: { state: SkillState; label: string }[] = [
  { state: "on", label: "On" },
  { state: "manual", label: "Manual" },
  { state: "off", label: "Off" },
];

// The SKILL.md skills Hive found, grouped by the folder they came from.
// Each row picks On, Manual or Off. See CONTEXT.md for what each means.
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
        On skills are in every new session. Manual skills stay out of the agent’s context until you call them with /name. Off skills are hidden everywhere. Your skill files are not changed.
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
                <div role="radiogroup" aria-label={`${skill.name} state`} className="flex shrink-0 rounded-md border p-0.5 text-xs">
                  {STATES.map(({ state, label }) => (
                    <button key={state} type="button" role="radio" aria-checked={skill.state === state}
                      onClick={() => skill.state !== state && void setState(skill.name, state)}
                      className={cn("rounded px-2 py-0.5 text-muted-foreground hover:text-foreground",
                        skill.state === state && "bg-muted font-medium text-foreground")}>
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
