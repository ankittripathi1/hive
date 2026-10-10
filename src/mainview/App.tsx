import { useCallback, useEffect, useState } from "react";
import { DEFAULT_MODELS } from "../shared/config";
import { Tabs } from "radix-ui";
import { ChatPane } from "@/components/ChatPane";
import { CodePane } from "@/components/CodePane";
import { NavRail } from "@/components/NavRail";
import { NotesPage } from "@/components/NotesPage";
import { SettingsPage } from "@/components/SettingsPage";
import { useBees } from "@/hooks/useBees";
import { useLimits } from "@/hooks/useLimits";
import { useProjects } from "@/hooks/useProjects";
import { useProviders } from "@/hooks/useProviders";
import { useTheme, useTypography } from "@/hooks/useTheme";
import { SessionTabs, sessionKey } from "@/components/SessionTabs";
import { useSettings } from "@/hooks/useSettings";
import { useDictationKey } from "@/hooks/useDictation";
import type { Access, Bee, ProviderInfo } from "../shared/bee";
import { onBeeDeleted, rpc } from "./rpc";
import { newDraft, type Selection, type View } from "./view";

// The whole window: the nav rail on the left, with the projects and their
// sessions, and the main area for whatever the nav rail picked.
export default function App() {
  const providers = useProviders();
  const projects = useProjects();
  const limits = useLimits();
  const { settings, save: saveSettings } = useSettings();
  useTheme(settings ? { ...settings, theme: settings.theme ?? "light" } : undefined);
  useTypography(settings ?? undefined);
  const bees = Object.values(useBees());
  const queen = bees.find((b) => b.role === "queen");

  const [view, setView] = useState<View>({ kind: "queen" });
  const [returnView, setReturnView] = useState<View>({ kind: "queen" });
  const [settingsSection, setSettingsSection] = useState<string>();
  function navigate(next: View) {
    if (next.kind === "settings" && view.kind !== "settings") {
      setReturnView(view);
      setSettingsSection(undefined);
    }
    setView(next);
  }
  // Dictation asks for its settings when the speech model is missing.
  const openDictationSettings = useCallback(() => {
    setView((current) => {
      if (current.kind !== "settings") setReturnView(current);
      return { kind: "settings" };
    });
    setSettingsSection("dictation");
  }, []);
  useDictationKey(settings, openDictationSettings);
  // The open chat per project, so coming back to a project shows the same session.
  const [openChat, setOpenChat] = useState<Record<string, Selection>>({});
  // The code pane stays open or closed across projects, like a window layout.
  const [codeOpen, setCodeOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("hive.sidebarCollapsed") === "true");
  function toggleSidebar() {
    setSidebarCollapsed((value) => !value);
  }
  useEffect(() => {
    localStorage.setItem("hive.sidebarCollapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setSidebarCollapsed((value) => !value);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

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

  return (
    <div className="flex h-full bg-background text-foreground">
      <NavRail
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
        view={view}
        onView={navigate}
        queen={queen}
        projects={projects.projects}
        bees={bees}
        selection={view.kind === "project" ? (openChat[view.path] ?? null) : null}
        onOpen={open}
        limits={limits}
        onAddProject={projects.add}
        onRemoveProject={projects.remove}
      />

      {queen && (
        <div className={view.kind === "queen" ? "hive-view flex min-w-0 flex-1" : "hidden"}>
          <ChatPane
            key={queen.id}
            active={view.kind === "queen"}
            bee={queen}
            cwd={queen.cwd}
            providers={providers}
            canWorktree={false}
            onCreated={() => {}}
          />
        </div>
      )}

      {Object.keys(openChat)
        .filter((path) => projects.projects.some((p) => p.path === path))
        .map((path) => (
          <div
            key={path}
            className={
              view.kind === "project" && view.path === path
                ? "hive-view flex min-w-0 flex-1 flex-col"
                : "hidden"
            }
          >
            <ProjectView
              path={path}
              active={view.kind === "project" && view.path === path}
              workers={workers.filter((b) => b.cwd === path)}
              canWorktree={!!projects.projects.find((p) => p.path === path)?.git}
              providers={providers}
              selection={openChat[path]}
              onSelect={(s) => open(path, s)}
              codeOpen={codeOpen}
              onToggleCode={() => setCodeOpen((open) => !open)}
              defaultModel={settings?.defaultModel ?? DEFAULT_MODELS.claude}
              defaultAccess={settings?.defaultAccess ?? "edits"}
            />
          </div>
        ))}

      {(view.kind === "notes" || view.kind === "docs") && (
        <div key={view.kind} className="hive-view flex min-w-0 flex-1">
          <NotesPage kind={view.kind} />
        </div>
      )}

      {view.kind === "settings" && settings && (
        <div className="hive-view flex min-w-0 flex-1">
          <SettingsPage
            initialSection={settingsSection}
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
        </div>
      )}
    </div>
  );
}

type ProjectViewProps = {
  active: boolean;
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
  active,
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
  const [tabs, setTabs] = useState<Selection[]>([selection]);
  const validTabs = tabs.filter((s) => s.kind === "new" || workers.some((b) => b.id === s.beeId));
  const shown = validTabs.some((s) => sessionKey(s) === sessionKey(selection))
    ? validTabs
    : [...validTabs, selection];
  useEffect(() => {
    setTabs((prev) =>
      prev.some((s) => sessionKey(s) === sessionKey(selection)) ? prev : [...prev, selection],
    );
  }, [sessionKey(selection)]);

  function close(s: Selection) {
    const remaining = shown.filter((tab) => sessionKey(tab) !== sessionKey(s));
    const fallback: Selection = remaining.at(-1) ?? newDraft(path);
    setTabs(remaining.length ? remaining : [fallback]);
    if (sessionKey(selection) === sessionKey(s)) onSelect(fallback);
  }

  useEffect(
    () =>
      onBeeDeleted((id) => {
        const removed = shown.find((s) => s.kind === "bee" && s.beeId === id);
        if (removed) close(removed);
      }),
    [shown, selection],
  );

  useEffect(() => {
    if (!active) return;
    function switchTab(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      if (document.activeElement?.closest('[role="dialog"]')) return;
      let next: Selection | undefined;
      if (event.ctrlKey && !event.metaKey && event.key === "Tab") {
        const index = shown.findIndex((s) => sessionKey(s) === sessionKey(selection));
        next = shown[(index + (event.shiftKey ? -1 : 1) + shown.length) % shown.length];
      } else if ((event.metaKey || event.ctrlKey) && !event.shiftKey && /^[1-9]$/.test(event.key)) {
        next = shown[Number(event.key) - 1];
      }
      if (next) {
        event.preventDefault();
        onSelect(next);
      }
    }
    window.addEventListener("keydown", switchTab);
    return () => window.removeEventListener("keydown", switchTab);
  }, [active, shown, selection, onSelect]);

  return (
    <Tabs.Root
      value={sessionKey(selection)}
      onValueChange={(key) => {
        const tab = shown.find((s) => sessionKey(s) === key);
        if (tab) onSelect(tab);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <SessionTabs
        selections={shown}
        workers={workers}
        onClose={close}
        onNew={() => onSelect(newDraft(path))}
      />
      {shown.map((tab) => {
        const bee = tab.kind === "bee" ? workers.find((b) => b.id === tab.beeId) : undefined;
        return (
          <Tabs.Content
            forceMount
            value={sessionKey(tab)}
            key={sessionKey(tab)}
            className="hive-view flex min-h-0 min-w-0 flex-1 outline-none data-[state=inactive]:hidden"
          >
            <ChatPane
              active={active && sessionKey(tab) === sessionKey(selection)}
              bee={bee}
              cwd={path}
              providers={providers}
              canWorktree={canWorktree}
              onCreated={(created) => {
                const next: Selection = { kind: "bee", beeId: created.id };
                setTabs((prev) => tab.kind === "new"
                  ? prev.map((s) => (sessionKey(s) === sessionKey(tab) ? next : s))
                  : prev.some((s) => sessionKey(s) === sessionKey(next)) ? prev : [...prev, next]);
                onSelect(next);
              }}
              onClose={() => close(tab)}
              codeOpen={codeOpen}
              onToggleCode={onToggleCode}
              defaultModel={defaultModel}
              defaultAccess={defaultAccess}
            />
            {codeOpen && <CodePane key={bee?.id ?? path} cwd={path} bee={bee} onClose={onToggleCode} />}
          </Tabs.Content>
        );
      })}
    </Tabs.Root>
  );
}
