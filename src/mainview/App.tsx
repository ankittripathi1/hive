import { useState } from "react";
import { BeeHeader } from "@/components/BeeHeader";
import { Composer } from "@/components/Composer";
import { PermissionPrompt } from "@/components/PermissionPrompt";
import { Sidebar, type Selection } from "@/components/Sidebar";
import { StatsBar } from "@/components/StatsBar";
import { Transcript } from "@/components/Transcript";
import { useBees } from "@/hooks/useBees";
import { useLimits } from "@/hooks/useLimits";
import { useProjects } from "@/hooks/useProjects";
import { useProviders } from "@/hooks/useProviders";
import { rpc } from "./rpc";
import type { ProviderId } from "../shared/bee";

export default function App() {
  const providers = useProviders();
  const projects = useProjects();
  const limits = useLimits();
  const bees = useBees();
  const [selection, setSelection] = useState<Selection | null>(null);

  // Choices for the next new session. Once a bee exists, its own record wins.
  const [provider, setProvider] = useState<ProviderId>("claude");
  const [model, setModel] = useState("sonnet");
  const [worktree, setWorktree] = useState(false);

  const bee = selection?.kind === "bee" ? bees[selection.beeId] : undefined;
  const queen = Object.values(bees).find((b) => b.role === "queen");

  // Opens the Queen's chat. Bun creates the Queen the first time.
  async function openQueen() {
    const q = await rpc.request.openQueen({});
    setSelection({ kind: "bee", beeId: q.id });
  }
  const cwd = selection?.kind === "new" ? selection.cwd : bee?.cwd;

  // In a new session, the first message creates the bee and selects it.
  // After that, messages go to the bee, even mid-turn.
  async function submit(text: string) {
    if (selection?.kind === "new") {
      const created = await rpc.request.createBee({ cwd: selection.cwd, provider, model, worktree });
      setSelection({ kind: "bee", beeId: created.id });
      await rpc.request.sendMessage({ beeId: created.id, text });
    } else if (bee) {
      await rpc.request.sendMessage({ beeId: bee.id, text });
    }
  }

  // A new provider has its own models, so pick its first one.
  function changeProvider(next: ProviderId) {
    setProvider(next);
    const first = providers.find((p) => p.id === next)?.models[0];
    if (first) setModel(first.id);
  }

  function changeModel(next: string) {
    setModel(next);
    if (bee) rpc.request.setModel({ beeId: bee.id, model: next });
  }

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar
        projects={projects.projects}
        bees={Object.values(bees)}
        queen={queen}
        onOpenQueen={openQueen}
        limits={limits}
        selection={selection}
        onSelect={setSelection}
        onAddProject={projects.add}
        onRemoveProject={projects.remove}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        {cwd ? (
          <>
            <BeeHeader
              bee={bee}
              cwd={cwd}
              providers={providers}
              provider={provider}
              model={model}
              onProviderChange={changeProvider}
              onModelChange={changeModel}
              onStop={() => bee && rpc.request.interrupt({ beeId: bee.id })}
              canWorktree={!!projects.projects.find((p) => p.path === cwd)?.git}
              worktree={worktree}
              onWorktreeChange={setWorktree}
              onMerge={() => bee && rpc.request.mergeBee({ beeId: bee.id })}
            />
            <StatsBar bee={bee} />
            <Transcript blocks={bee?.blocks ?? []} />
            {/* Oldest request first. The next one shows after this one is answered. */}
            {bee?.permissionRequests[0] && (
              <PermissionPrompt
                key={bee.permissionRequests[0].id}
                request={bee.permissionRequests[0]}
                onAnswer={(answer) =>
                  rpc.request.answerPermission({ beeId: bee.id, requestId: bee.permissionRequests[0].id, answer })
                }
              />
            )}
            <Composer
              placeholder={
                bee?.role === "queen" ? "Message the Queen..." : bee?.busy ? "Steer the bee..." : "Message the bee..."
              }
              onSubmit={submit}
            />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            Talk to the Queen, or add a project on the left and press + to start a session.
          </div>
        )}
      </main>
    </div>
  );
}
