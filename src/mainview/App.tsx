import { useEffect, useState } from "react";
import { ChatPane } from "@/components/ChatPane";
import { CodePane } from "@/components/CodePane";
import { NavRail } from "@/components/NavRail";
import { NotesPage } from "@/components/NotesPage";
import { SettingsPage } from "@/components/SettingsPage";
import { useBees } from "@/hooks/useBees";
import { useLimits } from "@/hooks/useLimits";
import { useProjects } from "@/hooks/useProjects";
import { useProviders } from "@/hooks/useProviders";
import { useTheme } from "@/hooks/useTheme";
import { useSettings } from "@/hooks/useSettings";
import type { Access, Bee, ProviderInfo } from "../shared/bee";
import { rpc } from "./rpc";
import type { Selection, View } from "./view";

// The whole window: the nav rail on the left, with the projects and their
// sessions, and the main area for whatever the nav rail picked.
export default function App() {
  const providers = useProviders();
  const projects = useProjects();
  const limits = useLimits();
  const { settings, save: saveSettings } = useSettings();
  const bees = Object.values(useBees());
  const queen = bees.find((b) => b.role === "queen");

  const [view, setView] = useState<View>({ kind: "queen" });
  useTheme(settings ? { ...settings, theme: settings.theme ?? "light" } : undefined);
  // The open chat per project, so coming back to a project shows the same session.
  const [openChat, setOpenChat] = useState<Record<string, Selection>>({});
  // The code pane stays open or closed across projects, like a window layout.
  const [codeOpen, setCodeOpen] = useState(false);
  const [returnView, setReturnView] = useState<View>({ kind: "queen" });
  function navigate(next: View) {
    if (next.kind === "settings" && view.kind !== "settings") setReturnView(view);
    setView(next);
  }

  // The Queen always exists. Bun creates her on first use.
  useEffect(() => {
    rpc.request.openQueen({});
  }, []);

  const workers = bees.filter((b) => b.role === "worker");

  // Shows a project with a session (or a new one) open.
  function open(path: string, selection: Selection) {
    setOpenChat((prev) => ({ ...prev, [path]: selection }));
    setView({ kind: "project", path });
  }

  // What a project shows: the session picked last, else its newest, else a new one.
  function selectionFor(path: string): Selection {
    const picked = openChat[path];
    if (picked) return picked;
    const newest = workers
      .filter((b) => b.cwd === path && !b.archived)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    return newest ? { kind: "bee", beeId: newest.id } : { kind: "new", cwd: path };
  }

  return (
    <div className="flex h-screen bg-background text-foreground">
      <NavRail
        view={view}
        onView={navigate}
        queen={queen}
        projects={projects.projects}
        bees={bees}
        selection={view.kind === "project" ? selectionFor(view.path) : null}
        onOpen={open}
        limits={limits}
        onAddProject={projects.add}
        onRemoveProject={projects.remove}
      />

      {view.kind === "queen" &&
        (queen ? (
          <ChatPane key={queen.id} bee={queen} cwd={queen.cwd} providers={providers} canWorktree={false} onCreated={() => {}} />
        ) : (
          <main className="flex-1" />
        ))}

      {view.kind === "project" && (
        <ProjectView
          path={view.path}
          workers={workers.filter((b) => b.cwd === view.path)}
          canWorktree={!!projects.projects.find((p) => p.path === view.path)?.git}
          providers={providers}
          selection={selectionFor(view.path)}
          onSelect={(s) => open(view.path, s)}
          codeOpen={codeOpen}
          onToggleCode={() => setCodeOpen((open) => !open)}
          defaultModel={settings?.defaultModel ?? "sonnet"}
          defaultAccess={settings?.defaultAccess ?? "edits"}
        />
      )}

      {(view.kind === "notes" || view.kind === "docs") && <NotesPage key={view.kind} kind={view.kind} />}

      {view.kind === "settings" && settings && (
        <SettingsPage
          settings={settings}
          providers={providers}
          onSave={saveSettings}
          onBack={() =>
            setView(
              returnView.kind === "project" &&
                !projects.projects.some((p) => p.path === returnView.path)
                ? { kind: "queen" }
                : returnView,
            )
          }
        />
      )}
    </div>
  );
}

type ProjectViewProps = {
  path: string;
  workers: Bee[];
  canWorktree: boolean;
  providers: ProviderInfo[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
  codeOpen: boolean;
  onToggleCode: () => void;
  defaultModel: string; // for new sessions
  defaultAccess: Access; // for new sessions
};

// One project: the open chat, and the code pane when it's open. The nav
// rail's tree picks the session.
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
  const bee = selection.kind === "bee" ? workers.find((b) => b.id === selection.beeId) : undefined;

  return (
    <>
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
