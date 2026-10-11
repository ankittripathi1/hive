import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_MODELS } from "../shared/config";
import { Tabs } from "radix-ui";
import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";
import { FilePreview, OpenFileContext, type OpenFile } from "@/components/FilePreview";
import { ChatPane } from "@/components/ChatPane";
import { SidebarLayout } from "@/components/ui/sidebar-layout";
import { NavRail } from "@/components/NavRail";
import { NotesPage } from "@/components/NotesPage";
import { ProjectSidebar, type SidebarTab } from "@/components/ProjectSidebar";
import { TaskDetail, taskKey } from "@/components/Tasks";
import { ChangeDetail, type OpenChange } from "@/components/Changes";
import { SettingsPage } from "@/components/SettingsPage";
import { useBees } from "@/hooks/useBees";
import { useLimits } from "@/hooks/useLimits";
import { useProjects } from "@/hooks/useProjects";
import { useProviders } from "@/hooks/useProviders";
import { useGit } from "@/hooks/useGit";
import { useTasks } from "@/hooks/useTasks";
import { useTheme, useTypography } from "@/hooks/useTheme";
import { SessionTabs, sessionKey } from "@/components/SessionTabs";
import { useSettings } from "@/hooks/useSettings";
import { useDictationKey } from "@/hooks/useDictation";
import type { Access, Bee, Project, ProviderInfo } from "../shared/bee";
import { onBeeDeleted, onProjectChanged, rpc } from "./rpc";
import { newDraft, type Selection, type View } from "./view";

// The whole window: the nav rail on the left, with the projects, and the main
// area for whatever the nav rail picked. A project brings its own sidebar,
// and its tab bar can hold a Queen tab next to its sessions.
export default function App() {
  const providers = useProviders();
  const projects = useProjects();
  const limits = useLimits();
  const { settings, save: saveSettings } = useSettings();
  useTheme(settings ? { ...settings, theme: settings.theme ?? "light" } : undefined);
  useTypography(settings ?? undefined);
  const bees = Object.values(useBees());
  const queen = bees.find((b) => b.role === "queen");

  const [view, setView] = useState<View>({ kind: "home" });
  const [returnView, setReturnView] = useState<View>({ kind: "home" });
  const [settingsSection, setSettingsSection] = useState<string>();
  function navigate(next: View) {
    if (next.kind === "settings" && view.kind !== "settings") {
      setReturnView(view);
      setSettingsSection(undefined);
    }
    setView(next);
  }
  // Opens one settings section, like Dictation when the speech model is
  // missing, or Skills from the /skills command.
  const openSettings = useCallback((section: string) => {
    setView((current) => {
      if (current.kind !== "settings") setReturnView(current);
      return { kind: "settings" };
    });
    setSettingsSection(section);
  }, []);
  const openDictationSettings = useCallback(() => openSettings("dictation"), [openSettings]);
  const openSkillsSettings = useCallback(() => openSettings("skills"), [openSettings]);
  useDictationKey(settings, openDictationSettings);
  // The open chat per project, so coming back to a project shows the same session.
  const [openChat, setOpenChat] = useState<Record<string, Selection>>({});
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

  // Removing the project that's showing goes home.
  useEffect(() => {
    if (view.kind === "project" && !projects.projects.some((p) => p.path === view.path)) setView({ kind: "home" });
  }, [view, projects.projects]);

  // Shows a project with a session (or a new one) open.
  function open(path: string, selection: Selection) {
    setOpenChat((prev) => ({ ...prev, [path]: selection }));
    setView({ kind: "project", path });
    localStorage.setItem("hive.lastProject", path);
  }

  // Opens the Queen tab in the project showing, or in the last one used.
  // With no projects, home shows her alone.
  function openQueen() {
    const last = localStorage.getItem("hive.lastProject");
    const path = view.kind === "project" ? view.path : (projects.projects.find((p) => p.path === last) ?? projects.projects[0])?.path;
    if (path) open(path, { kind: "queen" });
    else setView({ kind: "home" });
  }

  // At start, and after the last project closes, show the last project used.
  useEffect(() => {
    if (view.kind !== "home" || projects.projects.length === 0) return;
    const last = localStorage.getItem("hive.lastProject");
    const path = projects.projects.find((p) => p.path === last)?.path ?? projects.projects[0].path;
    open(path, openChat[path] ?? newDraft(path));
  }, [view, projects.projects]);

  return (
    <div className="flex h-full bg-background text-foreground">
      <SidebarLayout storageKey="hive.navWidth" label="main sidebar" defaultWidth={208} minWidth={176} maxWidth={288} collapsed={sidebarCollapsed} sidebar={
          <NavRail
            collapsed={sidebarCollapsed}
            onToggle={toggleSidebar}
            view={view}
            onView={navigate}
            queen={queen}
            queenOpen={view.kind === "home" || (view.kind === "project" && openChat[view.path]?.kind === "queen")}
            onOpenQueen={openQueen}
            projects={projects.projects}
            bees={bees}
            onOpenProject={(path) => open(path, openChat[path] ?? newDraft(path))}
            limits={limits}
            onAddProject={projects.add}
          />
      }>
        {view.kind === "home" && queen && (
          <div className="hive-view flex min-w-0 flex-1">
            <ChatPane
              key={queen.id}
              bee={queen}
              cwd={queen.cwd}
              providers={providers}
              canWorktree={false}
              onCreated={() => {}}
              onShowSkills={openSkillsSettings}
            />
          </div>
        )}

        {projects.projects
          .filter((project) => openChat[project.path])
          .map((project) => (
            <div
              key={project.path}
              className={
                view.kind === "project" && view.path === project.path
                  ? "hive-view flex min-w-0 flex-1"
                  : "hidden"
              }
            >
              <ProjectView
                project={project}
                queen={queen}
                onRemove={() => projects.remove(project.path)}
                active={view.kind === "project" && view.path === project.path}
                workers={workers.filter((b) => b.cwd === project.path)}
                providers={providers}
                selection={openChat[project.path]}
                onSelect={(s) => open(project.path, s)}
                defaultModel={settings?.defaultModel ?? DEFAULT_MODELS.claude}
                defaultAccess={settings?.defaultAccess ?? "edits"}
                onShowSkills={openSkillsSettings}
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
                    ? { kind: "home" }
                    : returnView,
                )
              }
            />
          </div>
        )}
      </SidebarLayout>
    </div>
  );
}

// How often GitHub issues reload while the task list or a task shows.
const ISSUES_RELOAD_MS = 60_000;

type ProjectViewProps = {
  active: boolean;
  project: Project;
  queen?: Bee;
  onRemove: () => void; // removes the project from Hive
  workers: Bee[];
  providers: ProviderInfo[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
  defaultModel: string; // for new sessions
  defaultAccess: Access; // for new sessions
  onShowSkills: () => void; // /skills opens the Skills settings
};

type SessionPreview = { cwd: string } & (
  | { kind: "file"; file: OpenFile }
  | { kind: "diff"; change: OpenChange }
);

// One project: its sidebar with sessions, tasks and changes, then either the
// open task or the session tabs with the open chat, and the diff pane on the
// right when a changed file is open.
function ProjectView({
  active,
  project,
  queen,
  onRemove,
  workers,
  providers,
  selection,
  onSelect,
  defaultModel,
  defaultAccess,
  onShowSkills,
}: ProjectViewProps) {
  const path = project.path;
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(
    () => (localStorage.getItem("hive.projectSidebarTab") as SidebarTab | null) ?? "sessions",
  );
  function pickSidebarTab(tab: SidebarTab) {
    setSidebarTab(tab);
    localStorage.setItem("hive.projectSidebarTab", tab);
  }

  // A task (by taskKey) shown in place of the chat. Opening any session closes it.
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [sidebarHidden, setSidebarHidden] = useState(() => localStorage.getItem(`hive.projectSidebarCollapsed:${path}`) === "true");
  const container = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(1200);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  function toggleProjectSidebar() {
    setSidebarHidden((hidden) => {
      localStorage.setItem(`hive.projectSidebarCollapsed:${path}`, String(!hidden));
      return !hidden;
    });
  }
  const selectedBee = selection.kind === "bee" ? workers.find((b) => b.id === selection.beeId) : undefined;
  const worktree = selectedBee?.worktree;
  const gitCwd = worktree?.path ?? path;
  const selectedKey = sessionKey(selection);
  // Each session owns its preview. Switching tabs restores it without leaking
  // another session's file, even when both sessions use the same folder.
  const [previews, setPreviews] = useState<Record<string, SessionPreview>>({});
  const savedPreview = previews[selectedKey];
  const preview = savedPreview?.cwd === gitCwd ? savedPreview : undefined;
  const openFile = preview?.kind === "file" ? preview.file : null;
  const openDiff = preview?.kind === "diff" ? preview.change : null;
  function closePreview(key = selectedKey) {
    setPreviews((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }
  function setOpenDiff(change: OpenChange | null) {
    if (!change) closePreview();
    else setPreviews((prev) => ({ ...prev, [selectedKey]: { cwd: gitCwd, kind: "diff", change } }));
  }
  const diffPanel = usePanelRef();
  const hasPreview = !openTask && !!preview;
  const sidebarCollapsed = sidebarHidden || (hasPreview && availableWidth < 1100);
  const stackedPreview = availableWidth - (sidebarCollapsed ? 56 : 256) < 760;
  function showFile(file: OpenFile) {
    setPreviews((prev) => ({ ...prev, [selectedKey]: { cwd: gitCwd, kind: "file", file } }));
  }
  function showDiff(change: OpenChange) {
    setOpenDiff(change);
  }

  // Bun watches the project folder. Any file change reloads the git status;
  // a change under tasks/ reloads the tasks too.
  const [fileReloads, setFileReloads] = useState(0);
  const [taskReloads, setTaskReloads] = useState(0);
  useEffect(
    () =>
      onProjectChanged((change) => {
        if (change.cwd !== path) return;
        setFileReloads((n) => n + 1);
        if (change.tasks) setTaskReloads((n) => n + 1);
      }),
    [path],
  );
  // GitHub issues change elsewhere, so they're polled while the tasks show.
  const tasksShown = active && (sidebarTab === "tasks" || openTask !== null);
  useEffect(() => {
    if (!tasksShown) return;
    setTaskReloads((n) => n + 1);
    const id = setInterval(() => setTaskReloads((n) => n + 1), ISSUES_RELOAD_MS);
    return () => clearInterval(id);
  }, [tasksShown]);

  const tasks = useTasks(path, taskReloads);
  const task = openTask ? tasks.sources?.flatMap((s) => s.tasks).find((t) => taskKey(t) === openTask) : undefined;

  // The Changes tab follows the open session: a worktree bee's own folder and
  // branch, or else the project folder. Worktrees live outside the watched
  // project, so theirs also reloads when the bee finishes a turn.
  const idleMark = selectedBee && !selectedBee.busy ? selectedBee.updatedAt : 0;
  const projectGit = useGit(path, fileReloads);
  const worktreeGit = useGit(worktree?.path ?? null, `${fileReloads}:${idleMark}`, true);
  const git = worktree ? worktreeGit : projectGit;

  const lists = { staged: git.status?.staged, unstaged: git.status?.unstaged, branch: git.branch };
  const change = openDiff ? lists[openDiff.list]?.find((c) => c.path === openDiff.path) : undefined;
  // A file that moved between staged and not staged, like after Stage, stays
  // open in its new list. One with no changes left closes.
  useEffect(() => {
    if (!openDiff || !git.status || change) return;
    const other = openDiff.list === "staged" ? "unstaged" : openDiff.list === "unstaged" ? "staged" : null;
    setOpenDiff(other && lists[other]?.some((c) => c.path === openDiff.path) ? { ...openDiff, list: other } : null);
  }, [git.status, git.branch, selectedKey, openDiff]);
  useEffect(() => setOpenTask(null), [sessionKey(selection)]);

  function openSession(next: Selection) {
    setOpenTask(null);
    onSelect(next);
  }

  const [tabs, setTabs] = useState<Selection[]>([selection]);
  const validTabs = tabs.filter((s) => s.kind !== "bee" || workers.some((b) => b.id === s.beeId));
  const shown = validTabs.some((s) => sessionKey(s) === sessionKey(selection))
    ? validTabs
    : [...validTabs, selection];
  useEffect(() => {
    setTabs((prev) =>
      prev.some((s) => sessionKey(s) === sessionKey(selection)) ? prev : [...prev, selection],
    );
  }, [sessionKey(selection)]);

  function close(s: Selection) {
    closePreview(sessionKey(s));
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
    <OpenFileContext.Provider value={showFile}>
    <div ref={container} className="flex h-full min-h-0 min-w-0 flex-1">
    <SidebarLayout collapsed={sidebarCollapsed} storageKey={`hive.projectSidebarWidth:${path}`} label="project sidebar" defaultWidth={256} minWidth={256} maxWidth={400} sidebar={
        <ProjectSidebar
          collapsed={sidebarCollapsed}
          onToggle={() => {
            if (sidebarCollapsed) {
              setSidebarHidden(false);
              localStorage.setItem(`hive.projectSidebarCollapsed:${path}`, "false");
              if (hasPreview && availableWidth < 1100) { closePreview(); }
            } else toggleProjectSidebar();
          }}
          project={project}
          bees={workers}
          providers={providers}
          selected={task ? null : selection}
          onOpen={openSession}
          onRemove={onRemove}
          tab={sidebarTab}
          onTab={pickSidebarTab}
          tasks={tasks.sources}
          tasksLoading={tasks.loading}
          tasksError={tasks.error}
          openTask={task ? taskKey(task) : null}
          onOpenTask={(t) => setOpenTask(taskKey(t))}
          projectBranch={projectGit.status?.branch ?? null}
          gitCwd={gitCwd}
          git={git.status}
          gitLog={git.log}
          gitBranch={git.branch}
          gitBase={worktree?.base}
          openChange={change ? openDiff : null}
          onOpenChange={showDiff}
          onGitChanged={git.reload}
        />
      }>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {task && (
            <TaskDetail
              task={task}
              cwd={path}
              onStart={(prompt) => openSession(newDraft(path, prompt))}
              onClose={() => setOpenTask(null)}
            />
          )}
          <Tabs.Root
            value={sessionKey(selection)}
            onValueChange={(key) => {
              const tab = shown.find((s) => sessionKey(s) === key);
              if (tab) onSelect(tab);
            }}
            className={task ? "hidden" : "flex min-h-0 min-w-0 flex-1 flex-col"}
          >
            <SessionTabs
              selections={shown}
              workers={workers}
              queen={queen}
              onMove={(from, to) =>
                setTabs((prev) => {
                  const next = prev.filter((s) => sessionKey(s) !== from);
                  const moved = prev.find((s) => sessionKey(s) === from);
                  const at = next.findIndex((s) => sessionKey(s) === to);
                  if (!moved || at < 0) return prev;
                  // Dropping on a tab to the right puts the moved tab after it.
                  const after = prev.findIndex((s) => sessionKey(s) === from) <= at;
                  next.splice(after ? at + 1 : at, 0, moved);
                  return next;
                })
              }
              onClose={close}
              onNew={() => onSelect(newDraft(path))}
            />
      <Group
        orientation={hasPreview && stackedPreview ? "vertical" : "horizontal"}
        className="h-full min-h-0 min-w-0 flex-1"
        onLayoutChanged={(_, { isUserInteraction }) => {
          const width = diffPanel.current?.getSize().inPixels;
          if (isUserInteraction && width && !stackedPreview) localStorage.setItem("hive.diffPaneWidth", String(Math.round(width)));
        }}
      >
        <Panel id="main" minSize={hasPreview && stackedPreview ? 240 : 320} className="flex min-h-0 min-w-0">
            {shown.map((tab) => {
              const bee = tab.kind === "queen" ? queen : tab.kind === "bee" ? workers.find((b) => b.id === tab.beeId) : undefined;
              if (tab.kind === "queen" && !bee) return null;
              return (
                <Tabs.Content
                  forceMount
                  value={sessionKey(tab)}
                  key={sessionKey(tab)}
                  className="hive-view flex min-h-0 min-w-0 flex-1 outline-none data-[state=inactive]:hidden"
                >
                  <ChatPane
                    active={active && !task && sessionKey(tab) === sessionKey(selection)}
                    bee={bee}
                    cwd={bee?.role === "queen" ? bee.cwd : path}
                    providers={providers}
                    canWorktree={!!project.git && tab.kind !== "queen"}
                    onCreated={(created) => {
                      const next: Selection = { kind: "bee", beeId: created.id };
                      if (tab.kind === "new") setPreviews((prev) => {
                        const draftKey = sessionKey(tab);
                        const draftPreview = prev[draftKey];
                        if (!draftPreview) return prev;
                        const moved = { ...prev, [sessionKey(next)]: draftPreview };
                        delete moved[draftKey];
                        return moved;
                      });
                      setTabs((prev) => tab.kind === "new"
                        ? prev.map((s) => (sessionKey(s) === sessionKey(tab) ? next : s))
                        : prev.some((s) => sessionKey(s) === sessionKey(next)) ? prev : [...prev, next]);
                      onSelect(next);
                    }}
                    onClose={() => close(tab)}
                    onShowChanges={() => pickSidebarTab("changes")}
                    onShowSkills={onShowSkills}
                    defaultModel={defaultModel}
                    defaultAccess={defaultAccess}
                    initialPrompt={tab.kind === "new" ? tab.prompt : undefined}
                  />
                </Tabs.Content>
              );
            })}
        </Panel>
        {(openFile || (openDiff && change)) && (
          <>
            <Separator
              aria-label="Resize file pane"
              data-axis={stackedPreview ? "vertical" : "horizontal"}
              className="hive-separator"
            />
            <Panel id="diff" panelRef={diffPanel} defaultSize={stackedPreview ? "45%" : Number(localStorage.getItem("hive.diffPaneWidth")) || "42%"} minSize={stackedPreview ? 200 : 320} className="flex min-h-0 min-w-0">
              {openFile ? <FilePreview key={`${gitCwd}:${openFile.path}`} cwd={gitCwd} file={openFile} reloadKey={`${fileReloads}:${idleMark}`} onClose={() => closePreview()} /> : openDiff && change ? <ChangeDetail
                key={`${gitCwd}:${openDiff.list}:${change.path}`}
                onOpenFile={() => showFile({ path: change.path })}
                cwd={gitCwd}
                change={change}
                list={openDiff.list}
                reloadKey={`${fileReloads}:${idleMark}`}
                onChanged={git.reload}
                onClose={() => closePreview()}
              /> : null}
            </Panel>
          </>
        )}
      </Group>
          </Tabs.Root>
      </div>
    </SidebarLayout>
    </div>
    </OpenFileContext.Provider>
  );
}
