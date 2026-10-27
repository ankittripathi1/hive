import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { onSkillsChanged, rpc } from "@/rpc";
import type { HiveSkill } from "@shared/skills";
import { Button } from "@/shared/ui/button";

export function SessionLearnings({ beeId }: { beeId?: string }) {
  const [skills, setSkills] = useState<HiveSkill[]>([]);
  const [loading, setLoading] = useState(!!beeId);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!beeId) return;
    let active = true;
    const refresh = () => {
      setError(false);
      void rpc.request.listSkills({}).then((items) => {
        if (active) setSkills(items.filter((skill) => skill.source.beeId === beeId && skill.status !== "retired"));
      }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    };
    const unsubscribe = onSkillsChanged(refresh);
    refresh();
    return () => { active = false; unsubscribe(); };
  }, [beeId, reload]);

  return <div className="px-4 pb-4">
    {loading ? <p role="status" className="py-4 text-xs text-muted-foreground">Loading session learnings…</p> : error ? <div role="alert" className="space-y-2 py-3 text-xs text-muted-foreground"><p>Couldn’t load learnings.</p><Button variant="muted" size="xs" onClick={() => { setLoading(true); setReload((value) => value + 1); }}>Try again</Button></div> : skills.length ? <ul className="space-y-2">{skills.map((skill) => <li key={skill.id}>
      <details className="rounded-xl bg-muted/25 px-3 py-3">
        <summary className="cursor-pointer text-sm font-medium [overflow-wrap:anywhere]">{skill.name.replaceAll("-", " ")}</summary>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{skill.description}</p>
        <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-6 font-sans">{skill.content}</pre>
      </details>
    </li>)}</ul> : <div className="rounded-xl bg-muted/25 px-5 py-6 text-center"><Sparkles aria-hidden="true" className="mx-auto mb-3 size-5 text-muted-foreground" /><p className="text-sm font-medium">Room for a new insight</p><p className="mt-2 text-xs leading-5 text-muted-foreground">Reusable learnings from this session appear here after Hive learns from completed work.</p></div>}
  </div>;
}
