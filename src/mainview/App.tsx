import { useEffect, useState } from "react";
import { ChatPane } from "@/components/ChatPane";
import { CodePane } from "@/components/CodePane";
import { NavRail } from "@/components/NavRail";
import { NotesPage } from "@/components/NotesPage";
import { SessionList } from "@/components/SessionList";
import { SettingsPage } from "@/components/SettingsPage";
import { useBees } from "@/hooks/useBees";
import { useLimits } from "@/hooks/useLimits";
import { useProjects } from "@/hooks/useProjects";
import { useProviders } from "@/hooks/useProviders";
import { useSettings } from "@/hooks/useSettings";
import type { Access, Bee, ProviderInfo, TerminalSession } from "../shared/bee";
import { rpc } from "./rpc";
import type { Selection, View } from "./view";

// The whole window: the nav rail on the left, then a middle column and the
// main area, which depend on the view the nav rail picked.
export default function App() {
  const providers = useProviders();
  const projects = useProjects();
  const limits = useLimits();
  const { settings, save: saveSettings } = useSettings();
  const bees = Object.values(useBees());
  const queen = bees.find((b) => b.role === "queen");

  const [view, setView] = useState<View>({ kind: "queen" });
  // The open chat per project, so coming back to a project shows the same session.
  const [openChat, setOpenChat] = useState<Record<string, Selection>>({});
  // The code pane stays open or closed across projects, like a window layout.
  const [codeOpen, setCodeOpen] = useState(false);

  // The Queen always exists. Bun creates her on first use.
  useEffect(() => {
    rpc.request.openQueen({});
  }, []);

  const workers = bees.filter((b) => b.role === "worker");

  // Opens a bee in its project's view, for example from the Queen's overview.
  function openBee(beeId: string) {
    const bee = bees.find((b) => b.id === beeId);
    if (!bee) return;
    setOpenChat((prev) => ({ ...prev, [bee.cwd]: { kind: "bee", beeId } }));
    setView({ kind: "project", path: bee.cwd });
  }

  return (
    <div className="flex h-screen bg-background text-foreground">
      <NavRail
        view={view}
        onView={setView}
        queen={queen}
        projects={projects.projects}
        bees={bees}
        limits={limits}
        onAddProject={projects.add}
        onRemoveProject={projects.remove}
      />

      {view.kind === "queen" && (
        <>
          <SessionList
            title="Bees"
            subtitle="Every open session, in all projects"
            bees={workers.filter((b) => !b.archived)}
            providers={providers}
            selection={null}
            onSelect={(s) => s.kind === "bee" && openBee(s.beeId)}
            emptyText="No bees yet. Ask the Queen to start one, or open a project."
            showProject
          />
          {queen ? (
            <ChatPane key={queen.id} bee={queen} cwd={queen.cwd} providers={providers} canWorktree={false} onCreated={() => {}} />
          ) : (
            <main className="flex-1" />
          )}
        </>
      )}

      {view.kind === "project" && (
        <ProjectView
          path={view.path}
          workers={workers.filter((b) => b.cwd === view.path)}
          canWorktree={!!projects.projects.find((p) => p.path === view.path)?.git}
          providers={providers}
          selection={openChat[view.path]}
          onSelect={(s) => setOpenChat((prev) => ({ ...prev, [view.path]: s }))}
          codeOpen={codeOpen}
          onToggleCode={() => setCodeOpen((open) => !open)}
          defaultModel={settings?.defaultModel ?? "sonnet"}
          defaultAccess={settings?.defaultAccess ?? "edits"}
        />
      )}

      {(view.kind === "notes" || view.kind === "docs") && <NotesPage key={view.kind} kind={view.kind} />}

      {view.kind === "settings" && settings && (
        <SettingsPage settings={settings} providers={providers} onSave={saveSettings} />
      )}
    </div>
  );
}

type ProjectViewProps = {
  path: string;
  workers: Bee[];
  canWorktree: boolean;
  providers: ProviderInfo[];
  selection: Selection | undefined;
  onSelect: (selection: Selection) => void;
  codeOpen: boolean;
  onToggleCode: () => void;
  defaultModel: string; // for new sessions
  defaultAccess: Access; // for new sessions
};

// One project: its sessions in the middle column, the open chat, and the
// code pane when it's open. With no session picked yet, it opens the newest
// one, or a new session if none exist.
function ProjectView({
  path,
  workers,
  canWorktree,
  providers,
  selection,
  onSelect,
  codeOpen,
  onToggleCode,
  defaultModel,
  defaultAccess,
}: ProjectViewProps) {
  const newest = workers.filter((b) => !b.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0];

  // Terminal sessions in this project. Reloads when the project or its bees
  // change, since opening one turns it into a bee.
  const [terminal, setTerminal] = useState<TerminalSession[]>([]);
  useEffect(() => {
    rpc.request.listTerminalSessions({ cwd: path }).then(setTerminal, () => setTerminal([]));
  }, [path, workers.length]);

  async function openTerminal(session: TerminalSession) {
    const bee = await rpc.request.openTerminalSession({ cwd: path, ...session });
    onSelect({ kind: "bee", beeId: bee.id });
  }
  const current: Selection = selection ?? (newest ? { kind: "bee", beeId: newest.id } : { kind: "new", cwd: path });
  const bee = current.kind === "bee" ? workers.find((b) => b.id === current.beeId) : undefined;

  return (
    <>
      {/* While the code pane is open, the session list steps aside so the chat
          and the diff both have room. Closing the pane brings it back. */}
      {!codeOpen && (
      <SessionList
        title={path.split("/").pop() ?? path}
        subtitle={path}
        bees={workers}
        providers={providers}
        selection={current}
        onSelect={onSelect}
        onNew={() => onSelect({ kind: "new", cwd: path })}
        emptyText="No sessions yet."
        terminal={terminal}
        onOpenTerminal={openTerminal}
      />
      )}
      <ChatPane
        key={bee?.id ?? `new:${path}`}
        bee={bee}
        cwd={path}
        providers={providers}
        canWorktree={canWorktree}
        onCreated={(created) => onSelect({ kind: "bee", beeId: created.id })}
        codeOpen={codeOpen}
        onToggleCode={onToggleCode}
        defaultModel={defaultModel}
        defaultAccess={defaultAccess}
      />
      {codeOpen && <CodePane key={bee?.id ?? path} cwd={path} bee={bee} />}
    </>
  );
}
