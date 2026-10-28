import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Crown, FileText, Folder, FolderPlus, LayoutTemplate, MessageSquare, MessageSquarePlus, NotebookPen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Settings, SquareTerminal } from "lucide-react";
import { TerminalPane } from "@/features/terminal/TerminalPane";
import { travel, visit, type Destination, type Navigation } from "@/features/navigation/navigation";
import { CHAT_MIN_WIDTH, PREVIEW_MIN_WIDTH, previewLayout } from "@/features/files/previewLayout";
import { DEFAULT_MODELS } from "../shared/config";
import { Tabs } from "radix-ui";
import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";
import { FilePreview, OpenFileContext, type OpenFile } from "@/features/files/FilePreview";
import { ChatPane } from "@/features/chat/ChatPane";
import { SidebarLayout } from "@/shared/ui/sidebar-layout";
import { usePanelTransition } from "@/shared/ui/usePanelTransition";
import { Button } from "@/shared/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { activeLayout, LAYOUTS, NARROW_WINDOW, switchLayout, type Layout, type LayoutName } from "@/features/layout/layout";
import { NavRail } from "@/features/navigation/NavRail";
import { PlanUsagePage } from "@/features/navigation/PlanUsage";
import { NotesPage } from "@/features/notes/NotesPage";
import { QuickSwitcher, type SwitcherItem } from "@/features/switcher/QuickSwitcher";
import type { NotesKind } from "@shared/rpc";
import { ProjectSidebar, type SidebarTab } from "@/features/projects/ProjectSidebar";
import { TaskDetail, taskKey } from "@/features/tasks/Tasks";
import { ChangeDetail, type OpenChange } from "@/features/changes/Changes";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { useBees } from "@/features/chat/useBees";
import { useLimits } from "@/features/navigation/useLimits";
import { useProjects } from "@/features/projects/useProjects";
import { useProviders } from "@/shared/useProviders";
import { useGit } from "@/features/changes/useGit";
import { useTasks } from "@/features/tasks/useTasks";
import { useTheme, useTypography } from "@/features/settings/useTheme";
import { SessionTabs, sessionKey } from "@/features/navigation/SessionTabs";
import { useSettings } from "@/features/settings/useSettings";
import { useDictationKey } from "@/features/dictation/useDictation";
import type { Access, Bee, Project, ProviderInfo } from "../shared/bee";
import { onBeeDeleted, onProjectChanged, rpc } from "./rpc";
import { newDraft, type Selection, type View } from "./view";

// The project/session tree stays on the left; each project keeps its chat
// and right inspector mounted while another project is showing.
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
  const [history, setHistory] = useState<Navigation>({ entries: [{ view: { kind: "home" } }], index: 0 });
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  function available({ view: destination, selection }: Destination) {
    if (destination.kind === "home") return projects.projects.length === 0;
    if (destination.kind !== "project") return true;
    return projects.projects.some((project) => project.path === destination.path) &&
      (selection?.kind !== "bee" || bees.some((bee) => bee.id === selection.beeId));
  }
  const backHistory = travel(history, -1, available);
  const forwardHistory = travel(history, 1, available);
  function go(direction: -1 | 1) {
    const next = direction === -1 ? backHistory : forwardHistory;
    if (next === history) return;
    const destination = next.entries[next.index];
    setHistory(next);
    setView(destination.view);
    if (destination.view.kind === "project" && destination.selection) {
      const { path } = destination.view;
      const selection = destination.selection;
      setOpenChat((previous) => ({ ...previous, [path]: selection }));
    }
  }
  const [returnView, setReturnView] = useState<View>({ kind: "home" });
  const [settingsSection, setSettingsSection] = useState<string>();
  function navigate(next: View) {
    if (next.kind === "settings" && view.kind !== "settings") {
      setReturnView(view);
      setSettingsSection(undefined);
    }
    setView(next);
    setHistory((previous) => visit(previous, { view: next, ...(next.kind === "project" ? { selection: openChat[next.path] } : {}) }));
  }
  // Dictation asks for its settings when the speech model is missing.
  const openDictationSettings = useCallback(() => {
    setView((current) => {
      if (current.kind !== "settings") setReturnView(current);
      return { kind: "settings" };
    });
    setSettingsSection("dictation");
    setHistory((previous) => visit(previous, { view: { kind: "settings" } }));
  }, []);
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
  const [narrow, setNarrow] = useState(() => window.innerWidth < NARROW_WINDOW);
  useEffect(() => {
    const resize = () => setNarrow(window.innerWidth < NARROW_WINDOW);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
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
    setHistory((previous) => {
      const destination: Destination = { view: { kind: "project", path }, selection };
      // The startup placeholder is not a destination the user visited.
      return previous.entries.length === 1 && previous.entries[0].view.kind === "home"
        ? { entries: [destination], index: 0 }
        : visit(previous, destination);
    });
    localStorage.setItem("hive.lastProject", path);
  }

  // Opens the Queen tab in the project showing, or in the last one used.
  // With no projects, home shows her alone.
  function openQueen() {
    const last = localStorage.getItem("hive.lastProject");
    const path = view.kind === "project" ? view.path : (projects.projects.find((p) => p.path === last) ?? projects.projects[0])?.path;
    if (path) open(path, { kind: "queen" });
    else navigate({ kind: "home" });
  }

  // The ⌘P quick switcher. The project tree stays the main way around;
  // this is a faster second path to the same places. ⌘⇧N opens it as a
  // project picker for a new session.
  const [switcher, setSwitcher] = useState<"all" | "new-session" | null>(null);
  const [noteRequest, setNoteRequest] = useState<{ kind: NotesKind; path: string } | null>(null);
  // Actions of the project showing. Its ProjectView fills this in.
  const projectCommands = useRef<ProjectCommands | null>(null);
  const currentPath = view.kind === "project" ? view.path : (projects.projects.find((p) => p.path === localStorage.getItem("hive.lastProject")) ?? projects.projects[0])?.path;
  function newSession() {
    if (currentPath) open(currentPath, newDraft(currentPath));
    else projects.add();
  }
  // App-wide shortcuts: ⌘B sidebar, ⌘P switcher, ⌘N new session here,
  // ⌘⇧N new session in a picked project. Ctrl works in place of ⌘.
  const appKeys = useRef<(event: KeyboardEvent) => void>(() => {});
  appKeys.current = (event) => {
    if (event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return;
    const key = `${event.shiftKey ? "shift+" : ""}${event.code}`;
    const run = {
      KeyB: toggleSidebar,
      KeyP: () => setSwitcher((value) => value ? null : "all"),
      KeyN: newSession,
      "shift+KeyN": () => setSwitcher("new-session"),
    }[key];
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  };
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => appKeys.current(event);
    // Capture, so the terminal and editors don't take the key first.
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, []);
  const projectName = (path: string) => projects.projects.find((p) => p.path === path)?.name;
  const inProject = view.kind === "project";
  const switcherItems: SwitcherItem[] = [
    ...projects.projects.map((project): SwitcherItem => ({
      id: `project:${project.path}`, group: "Projects", label: project.name, hint: project.path, icon: <Folder />,
      run: () => open(project.path, openChat[project.path] ?? newDraft(project.path)),
    })),
    ...(queen ? [{ id: "session:queen", group: "Sessions", label: "Queen Bee", icon: <Crown />, run: openQueen } satisfies SwitcherItem] : []),
    ...workers.filter((bee) => !bee.archived && projectName(bee.cwd)).map((bee): SwitcherItem => ({
      id: `session:${bee.id}`, group: "Sessions", label: bee.title, hint: projectName(bee.cwd), icon: <MessageSquare />,
      run: () => open(bee.cwd, { kind: "bee", beeId: bee.id }),
    })),
    ...(currentPath ? [{ id: "command:new-session", group: "Commands", label: "New session", hint: projectName(currentPath), shortcut: "⌘N", icon: <MessageSquarePlus />, run: newSession } satisfies SwitcherItem] : []),
    { id: "command:new-session-in", group: "Commands", label: "New session in project…", shortcut: "⌘⇧N", icon: <MessageSquarePlus />, run: () => setSwitcher("new-session") },
    { id: "command:add-project", group: "Commands", label: "Add project", icon: <FolderPlus />, run: projects.add },
    { id: "command:sidebar", group: "Commands", label: "Toggle sidebar", shortcut: "⌘B", icon: <PanelLeftOpen />, run: toggleSidebar },
    ...(inProject ? [
      { id: "command:inspector", group: "Commands", label: "Toggle project inspector", shortcut: "⌥⌘B", icon: <PanelRightOpen />, run: () => projectCommands.current?.toggleInspector() },
      { id: "command:terminal", group: "Commands", label: "Toggle terminal", shortcut: "⌘`", icon: <SquareTerminal />, run: () => projectCommands.current?.toggleTerminal() },
      ...(Object.keys(LAYOUTS) as LayoutName[]).map((name): SwitcherItem => ({
        id: `command:layout:${name}`, group: "Commands", label: `${LAYOUTS[name].label} layout`, shortcut: `⌘⇧${LAYOUTS[name].key.toUpperCase()}`, icon: <LayoutTemplate />,
        run: () => projectCommands.current?.pickLayout(name),
      })),
    ] satisfies SwitcherItem[] : []),
    { id: "command:notes", group: "Commands", label: "Open Notes", icon: <NotebookPen />, run: () => navigate({ kind: "notes" }) },
    { id: "command:docs", group: "Commands", label: "Open Docs", icon: <FileText />, run: () => navigate({ kind: "docs" }) },
    { id: "command:settings", group: "Commands", label: "Open Settings", icon: <Settings />, run: () => navigate({ kind: "settings" }) },
  ];
  const newSessionItems = projects.projects.map((project): SwitcherItem => ({
    id: `new-session:${project.path}`, group: "Projects", label: project.name, hint: project.path, icon: <Folder />,
    run: () => open(project.path, newDraft(project.path)),
  }));

  // At start, and after the last project closes, show the last project used.
  useEffect(() => {
    if (view.kind !== "home" || projects.projects.length === 0) return;
    const last = localStorage.getItem("hive.lastProject");
    const path = projects.projects.find((p) => p.path === last)?.path ?? projects.projects[0].path;
    open(path, openChat[path] ?? newDraft(path));
  }, [view, projects.projects]);

  // Tells Bun which session is on screen, so it skips notices about that one.
  const projectChat = view.kind === "project" ? openChat[view.path] : undefined;
  const shownBeeId =
    view.kind === "home" || projectChat?.kind === "queen" ? queen?.id ?? null
      : projectChat?.kind === "bee" ? projectChat.beeId
      : null;
  useEffect(() => {
    rpc.send.viewingBee({ beeId: shownBeeId });
  }, [shownBeeId]);

  const backForward = (
    <>
      <Button variant="quiet" size="icon-sm" aria-label="Go back" title="Go back" disabled={backHistory === history} onClick={() => go(-1)}><ChevronLeft className="size-4" /></Button>
      <Button variant="quiet" size="icon-sm" aria-label="Go forward" title="Go forward" disabled={forwardHistory === history} onClick={() => go(1)}><ChevronRight className="size-4" /></Button>
    </>
  );
  const viewTitle = view.kind !== "project" && view.kind !== "settings" && <span className="px-2 text-sm font-medium capitalize">{view.kind === "home" ? "Queen Bee" : view.kind === "usage" ? "Plan usage" : view.kind}</span>;
  // Keep window controls and tabs mounted in one place while navigation slides.

  return (
    <div className="hive-app flex h-full flex-col text-foreground">
      <QuickSwitcher
        key={switcher === "new-session" ? "new-session" : "all"} // a fresh search box for each mode
        open={switcher !== null}
        onOpenChange={(value) => setSwitcher(value ? "all" : null)}
        items={switcher === "new-session" ? newSessionItems : switcherItems}
        pickPrompt={switcher === "new-session" ? "Start a new session in…" : undefined}
        onOpenNote={(kind, path) => {
          setNoteRequest({ kind, path });
          navigate({ kind });
        }}
      />
        <header aria-label="Window toolbar" className="hive-window-toolbar electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-2 bg-sidebar pr-3 pl-20">
          <div className="electrobun-webkit-app-region-no-drag flex shrink-0 items-center gap-0.5">
            {backForward}
            <Button variant="quiet" size="icon-sm" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title="Toggle sidebar (⌘B)" aria-expanded={!sidebarCollapsed} onClick={toggleSidebar}>
              <span className="hive-panel-toggle" data-collapsed={sidebarCollapsed || undefined}><PanelLeftOpen /><PanelLeftClose /></span>
            </Button>
          </div>
          <div ref={setToolbar} className="electrobun-webkit-app-region-no-drag flex min-w-0 flex-1 items-center">
            {viewTitle}
          </div>
        </header>
      <div className={view.kind === "settings" ? "hidden" : "flex min-h-0 flex-1"}>
        <SidebarLayout storageKey="hive.navWidth" label="main sidebar" defaultWidth={272} minWidth={224} maxWidth={400} collapsed={sidebarCollapsed} sidebar={
            <NavRail
              collapsed={sidebarCollapsed}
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
              projectsLoading={projects.loading}
              projectError={projects.error}
              onDismissProjectError={projects.dismissError}
              onOpenSession={open}
              onRemoveProject={projects.remove}
              selected={projectChat}
            />
        }>
          {view.kind === "home" && queen && (
            <div className="hive-view flex min-h-0 min-w-0 flex-1">
              <div className="hive-surface flex min-h-0 min-w-0 flex-1 flex-col">
                <ChatPane
                  key={queen.id}
                  bee={queen}
                  cwd={queen.cwd}
                  providers={providers}
                  canWorktree={false}
                  onCreated={() => {}}
                />
              </div>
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
                  toolbar={view.kind === "project" && view.path === project.path ? toolbar : null}
                  project={project}
                  queen={queen}
                  active={view.kind === "project" && view.path === project.path}
                  narrow={narrow}
                  commands={projectCommands}
                  navCollapsed={sidebarCollapsed}
                  onNavCollapsed={setSidebarCollapsed}
                  workers={workers.filter((b) => b.cwd === project.path)}
                  providers={providers}
                  selection={openChat[project.path]}
                  onSelect={(s) => open(project.path, s)}
                  defaultModel={settings?.defaultModel ?? DEFAULT_MODELS.claude}
                  defaultAccess={settings?.defaultAccess ?? "edits"}
                />
              </div>
            ))}

          {view.kind === "usage" && <PlanUsagePage limits={limits} />}
          {(view.kind === "notes" || view.kind === "docs") && (
            <div key={view.kind} className="hive-view flex min-h-0 min-w-0 flex-1">
              <NotesPage kind={view.kind} request={noteRequest?.kind === view.kind ? noteRequest : undefined} />
            </div>
          )}

        </SidebarLayout>
      </div>
      {view.kind === "settings" && settings && (
        <div className="hive-view flex min-h-0 min-w-0 flex-1">
          <SettingsPage
            toolbar={toolbar}
            collapsed={sidebarCollapsed}
            initialSection={settingsSection}
            settings={settings}
            providers={providers}
            onSave={saveSettings}
            onBack={() =>
              navigate(
                returnView.kind === "project" &&
                  !projects.projects.some((p) => p.path === returnView.path)
                  ? { kind: "home" }
                  : returnView,
              )
            }
          />
        </div>
      )}
    </div>
  );
}

// How often GitHub issues reload while the task list or a task shows.
const ISSUES_RELOAD_MS = 60_000;

// What the quick switcher can do in the project showing.
type ProjectCommands = {
  toggleInspector: () => void;
  toggleTerminal: () => void;
  pickLayout: (name: LayoutName) => void;
};

type ProjectViewProps = {
  active: boolean;
  commands: React.MutableRefObject<ProjectCommands | null>; // filled in while this project shows
  narrow: boolean; // the window is too narrow for the sidebar and the inspector together
  navCollapsed: boolean;
  onNavCollapsed: (collapsed: boolean) => void;
  toolbar: HTMLDivElement | null;
  project: Project;
  queen?: Bee;
  workers: Bee[];
  providers: ProviderInfo[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
  defaultModel: string; // for new sessions
  defaultAccess: Access; // for new sessions
};

type SessionPreview = { cwd: string } & (
  | { kind: "file"; file: OpenFile }
  | { kind: "diff"; change: OpenChange }
);

// Chat stays mounted in the center. Tasks, changes and files share the right pane.
function ProjectView({
  active,
  commands,
  narrow,
  navCollapsed,
  onNavCollapsed,
  toolbar,
  project,
  queen,
  workers,
  providers,
  selection,
  onSelect,
  defaultModel,
  defaultAccess,
}: ProjectViewProps) {
  const path = project.path;
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(null);
  function pickSidebarTab(tab: SidebarTab) {
    setInspectorOpen(true);
    setSidebarTab(tab);
  }

  // Task details stay beside the chat until the user returns to the list.
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [sidebarHidden, setSidebarHidden] = useState(() => localStorage.getItem(`hive.inspectorCollapsed:${path}`) === "true");
  const workspace = useRef<HTMLDivElement>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // Hidden projects keep their last dimensions until they are shown again.
        if (entry.contentRect.width <= 0) continue;
        if (entry.target === workspace.current) setWorkspaceWidth(entry.contentRect.width);
      }
    });
    if (workspace.current) observer.observe(workspace.current);
    return () => observer.disconnect();
  }, []);
  function setInspectorOpen(open: boolean) {
    localStorage.setItem(`hive.inspectorCollapsed:${path}`, String(!open));
    setSidebarHidden(!open);
  }
  function toggleProjectSidebar() {
    setInspectorOpen(sidebarHidden);
  }
  const selectedBee = selection.kind === "bee" ? workers.find((b) => b.id === selection.beeId) : undefined;
  const worktree = selectedBee?.worktree;
  const gitCwd = worktree?.path ?? path;
  const [terminalOpen, setTerminalOpen] = useState(false);
  const terminalTransition = usePanelTransition(terminalOpen);
  const navigationTransition = usePanelTransition(!navCollapsed);
  const [terminalFolders, setTerminalFolders] = useState<string[]>([]);
  const terminalPanel = usePanelRef();
  useEffect(() => {
    const saved = Number(localStorage.getItem("hive.terminalHeight"));
    terminalPanel.current?.resize(terminalOpen ? `${saved >= 10 && saved <= 75 ? saved : 35}%` : 0);
    if (terminalOpen) setTerminalFolders((folders) => folders.includes(gitCwd) ? folders : [...folders, gitCwd]);
  }, [terminalOpen, gitCwd]);
  useEffect(() => {
    if (!active) return;
    const keydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.code === "Backquote") {
        event.preventDefault();
        event.stopPropagation();
        setTerminalOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, [active]);

  // On a narrow window only one of the sidebar and the inspector stays open.
  // Opening the sidebar closes the inspector. Anything else that leaves both
  // open collapses the sidebar, and a wide window brings that sidebar back.
  const navWas = useRef(navCollapsed);
  const navAutoCollapsed = useRef(false);
  useEffect(() => {
    const navOpened = navWas.current && !navCollapsed;
    navWas.current = navCollapsed;
    if (navOpened) navAutoCollapsed.current = false;
    if (!active) return;
    if (!narrow) {
      if (navAutoCollapsed.current && navCollapsed) onNavCollapsed(false);
      navAutoCollapsed.current = false;
      return;
    }
    if (navCollapsed || sidebarHidden) return;
    if (navOpened) setInspectorOpen(false);
    else {
      navAutoCollapsed.current = true;
      onNavCollapsed(true);
    }
  }, [active, narrow, navCollapsed, sidebarHidden]);

  // Focus and Review. `layoutBefore` is what picking the same layout again returns to.
  const layout: Layout = { navCollapsed, inspectorOpen: !sidebarHidden, inspectorTab: sidebarTab, terminalOpen };
  const shownLayout = activeLayout(layout);
  const [layoutBefore, setLayoutBefore] = useState<Layout | null>(null);
  function pickLayout(name: LayoutName) {
    const next = switchLayout(layout, layoutBefore, name);
    setLayoutBefore(next.before);
    navAutoCollapsed.current = false;
    onNavCollapsed(next.layout.navCollapsed);
    setInspectorOpen(next.layout.inspectorOpen);
    setSidebarTab(next.layout.inspectorTab);
    setTerminalOpen(next.layout.terminalOpen);
  }
  const pickLayoutRef = useRef(pickLayout);
  pickLayoutRef.current = pickLayout;
  useEffect(() => {
    if (active) commands.current = { toggleInspector: toggleProjectSidebar, toggleTerminal: () => setTerminalOpen((open) => !open), pickLayout };
  });
  useEffect(() => {
    if (!active) return;
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || !event.shiftKey || !(event.metaKey || event.ctrlKey)) return;
      const name = (Object.keys(LAYOUTS) as LayoutName[]).find((n) => event.code === `Key${LAYOUTS[n].key.toUpperCase()}`);
      if (!name) return;
      event.preventDefault();
      pickLayoutRef.current(name);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [active]);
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
  const inspectorOpen = !sidebarHidden;
  const inspectorTransition = usePanelTransition(inspectorOpen);
  const { stacked: stackedPreview, size: previewSize } = previewLayout(workspaceWidth, Number(localStorage.getItem("hive.diffPaneWidth")));
  // Restore the saved size only on a toggle or axis change; dragging stays immediate.
  useEffect(() => {
    diffPanel.current?.resize(inspectorOpen ? previewSize : 0);
  }, [inspectorOpen, stackedPreview]);
  function showFile(file: OpenFile) {
    pickSidebarTab("files");
    setPreviews((prev) => ({ ...prev, [selectedKey]: { cwd: gitCwd, kind: "file", file } }));
  }
  function showDiff(change: OpenChange) {
    pickSidebarTab("changes");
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
  const tasksShown = active && inspectorOpen && sidebarTab === "tasks";
  useEffect(() => {
    if (!tasksShown) return;
    setTaskReloads((n) => n + 1);
    const id = setInterval(() => setTaskReloads((n) => n + 1), ISSUES_RELOAD_MS);
    return () => clearInterval(id);
  }, [tasksShown]);

  const tasks = useTasks(path, taskReloads);
  const task = openTask ? tasks.sources?.flatMap((s) => s.tasks).find((t) => taskKey(t) === openTask) : undefined;

  // The Changes panel follows the open session: a worktree bee's own folder and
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

  function openSession(next: Selection) {
    onSelect(next);
  }

  // The tabs go in the window bar when it shows, else on top of this column.
  function placeTabs(tabs: React.ReactNode) {
    const contents = <div className="electrobun-webkit-app-region-no-drag flex min-w-0 flex-1 items-center">
      <div className="min-w-0 flex-1">{tabs}</div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="quiet" size="icon-sm" type="button" aria-label="Layouts" title="Layouts">
            <LayoutTemplate size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(Object.keys(LAYOUTS) as LayoutName[]).map((name) => (
            <DropdownMenuItem key={name} onSelect={() => pickLayout(name)}>
              <Check className={shownLayout === name ? "" : "invisible"} />
              <span className="flex-1">{LAYOUTS[name].label}</span>
              <kbd className="text-xs text-muted-foreground">⌘⇧{LAYOUTS[name].key.toUpperCase()}</kbd>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="quiet" size="icon-sm" type="button" aria-label={sidebarHidden ? "Open project inspector" : "Close project inspector"} aria-expanded={!sidebarHidden} title="Toggle project inspector (⌥⌘B)" onClick={toggleProjectSidebar}><span className="hive-panel-toggle" data-collapsed={sidebarHidden || undefined}><PanelRightOpen /><PanelRightClose /></span></Button>
      <Button variant="quiet" size="icon-sm" type="button" aria-label="Toggle terminal" aria-pressed={terminalOpen} title="Toggle terminal (⌘` / Ctrl+`)" className="mx-1" onClick={() => setTerminalOpen((open) => !open)}><SquareTerminal size={16} /></Button>
    </div>;
    if (toolbar) return createPortal(contents, toolbar);
    return <div className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center hive-section-header">{contents}</div>;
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

  // Project shortcuts: ⌘W (or Ctrl+W) closes the tab, ⌥⌘B toggles the
  // inspector, ⌥⌘1–3 open or close its Changes, Tasks and Files panels.
  const projectKeys = useRef<(event: KeyboardEvent) => void>(() => {});
  projectKeys.current = (event) => {
    if (event.isComposing || event.shiftKey || !(event.metaKey || event.ctrlKey)) return;
    if (document.activeElement?.closest('[role="dialog"]')) return;
    let run: (() => void) | undefined;
    if (!event.altKey && event.code === "KeyW") {
      // Ctrl+W deletes a word in the terminal, so leave it there.
      if (!event.metaKey && document.activeElement?.closest(".xterm")) return;
      // The last draft tab can't close, same as its close button.
      run = selection.kind === "new" && shown.length === 1 ? () => {} : () => close(selection);
    } else if (event.altKey && event.code === "KeyB") {
      run = toggleProjectSidebar;
    } else if (event.altKey) {
      const tab = ({ Digit1: "changes", Digit2: "tasks", Digit3: "files" } as const)[event.code as "Digit1"];
      if (tab) run = () => inspectorOpen && sidebarTab === tab ? setInspectorOpen(false) : pickSidebarTab(tab);
    }
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  };
  useEffect(() => {
    if (!active) return;
    const keydown = (event: KeyboardEvent) => projectKeys.current(event);
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, [active]);

  const sessionTabs = (
    <SessionTabs
      selections={shown}
      activeKey={sessionKey(selection)}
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
  );

  return (
    <OpenFileContext.Provider value={showFile}>
      <div ref={workspace} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Group
          orientation="vertical"
          className={`min-h-0 flex-1 ${terminalTransition.sliding ? "hive-panel-sliding" : ""}`}
          onLayoutChanged={(_, { isUserInteraction }) => {
            const height = terminalPanel.current?.getSize().asPercentage;
            if (isUserInteraction && terminalOpen && height && height >= 10) localStorage.setItem("hive.terminalHeight", String(Math.round(height)));
          }}
        >
          <Panel id="workspace" minSize="25%" className="flex min-h-0 flex-col">
          <Tabs.Root
            value={sessionKey(selection)}
            onValueChange={(key) => {
              const tab = shown.find((s) => sessionKey(s) === key);
              if (tab) onSelect(tab);
            }}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
         >
            <Group
              orientation={stackedPreview ? "vertical" : "horizontal"}
              className={`h-full min-h-0 min-w-0 flex-1 ${inspectorTransition.sliding ? "hive-panel-sliding" : ""}`}
              onLayoutChanged={(_, { isUserInteraction }) => {
                const width = diffPanel.current?.getSize().inPixels;
                if (isUserInteraction && width && !stackedPreview && !narrow) localStorage.setItem("hive.diffPaneWidth", String(Math.round(width)));
              }}
           >
              <Panel id="main" minSize={!inspectorOpen ? 0 : stackedPreview ? "25%" : CHAT_MIN_WIDTH} className="hive-surface flex min-h-0 min-w-0 flex-col">
                  {placeTabs(sessionTabs)}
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
                          draftKey={sessionKey(tab)}
                          active={active && sessionKey(tab) === sessionKey(selection)}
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
                          defaultModel={defaultModel}
                          defaultAccess={defaultAccess}
                          initialPrompt={tab.kind === "new" ? tab.prompt : undefined}
                        />
                      </Tabs.Content>
                    );
                  })}
              </Panel>
                  <Separator disabled={!inspectorOpen} aria-label="Resize project inspector" data-axis={stackedPreview ? "vertical" : "horizontal"} data-closed={!inspectorOpen || undefined} className="hive-separator hive-animated-separator" />
                  <Panel key={stackedPreview ? "stacked-inspector" : "side-inspector"} id="inspector" panelRef={diffPanel} defaultSize={inspectorOpen ? previewSize : 0} minSize={!inspectorOpen ? 0 : stackedPreview ? "25%" : PREVIEW_MIN_WIDTH} maxSize={!inspectorOpen ? 0 : stackedPreview ? "75%" : Math.max(PREVIEW_MIN_WIDTH, workspaceWidth - CHAT_MIN_WIDTH)} className="hive-surface flex min-h-0 min-w-0 overflow-hidden">
                    <div hidden={!inspectorTransition.present} aria-hidden={!inspectorOpen} {...(!inspectorOpen ? { inert: "" } : {})} className="h-full min-h-0 flex-1" style={{ minWidth: stackedPreview ? undefined : PREVIEW_MIN_WIDTH }}>
                    <ProjectSidebar
                      project={project} tab={sidebarTab} onTab={pickSidebarTab}
                      tasks={tasks.sources} tasksLoading={tasks.loading} tasksError={tasks.error}
                      openTask={task ? taskKey(task) : null} onOpenTask={(t) => setOpenTask(taskKey(t))}
                      gitCwd={gitCwd} git={git.status} gitLog={git.log} gitBranch={git.branch} gitBase={worktree?.base}
                      openChange={change ? openDiff : null} onOpenChange={showDiff} onGitChanged={git.reload}
                      taskDetail={task ? <TaskDetail task={task} cwd={path} onStart={(prompt) => openSession(newDraft(path, prompt))} onClose={() => setOpenTask(null)} /> : null}
                      fileDetail={openFile ? <FilePreview key={`${gitCwd}:${openFile.path}`} cwd={gitCwd} file={openFile} reloadKey={`${fileReloads}:${idleMark}`} onClose={() => closePreview()} /> : null}
                      changeDetail={openDiff && change ? <ChangeDetail key={`${gitCwd}:${openDiff.list}:${change.path}`} onOpenFile={() => showFile({ path: change.path })} cwd={gitCwd} change={change} list={openDiff.list} reloadKey={`${fileReloads}:${idleMark}`} onChanged={git.reload} onClose={() => closePreview()} /> : null}
                    />
                    </div>
                  </Panel>
            </Group>
          </Tabs.Root>
        </Panel>
        <Separator disabled={!terminalOpen} aria-label="Resize terminal" data-axis="vertical" data-closed={!terminalOpen || undefined} className="hive-separator hive-animated-separator" />
        <Panel id="terminal" panelRef={terminalPanel} defaultSize={0} minSize={0} maxSize="75%" className="overflow-hidden">
          {terminalFolders.map((cwd) => <div key={cwd} aria-hidden={!terminalOpen} {...(!terminalOpen ? { inert: "" } : {})} className={terminalTransition.present && cwd === gitCwd ? "h-full min-h-0" : "hidden"}>
            <TerminalPane cwd={cwd} active={active && terminalOpen && cwd === gitCwd} resizing={terminalTransition.sliding || navigationTransition.sliding} onHide={() => setTerminalOpen(false)} />
          </div>)}
        </Panel>
        </Group>
      </div>
    </OpenFileContext.Provider>
  );
}
