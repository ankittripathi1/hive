import "./log";
import { which } from "./shellPath";
import { Terminals } from "./terminal";
import { mergeCommands } from "../shared/commands";
import { BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
import type { HiveRPC, NotesKind } from "../shared/rpc";
import type { Bee } from "../shared/bee";
import { claudeEngine } from "./engines/claude";
import { codexEngine } from "./engines/codex";
import { ollamaEngine } from "./engines/ollama";
import { opencodeEngine } from "./engines/opencode";
import { isImageUpload, readImageDataUrl, saveFile, saveImage, withFilePaths } from "./attachments";
import { BeeManager } from "./beeManager";
import { BeeStore } from "./beeStore";
import { exportTranscript } from "./exportTranscript";
import { setUpMenu } from "./menu";
import { changeSettings, DB_PATH, HIVE_DIR, loadConfig } from "./home";
import { createFolder, createNote, deleteFolder, deleteNote, listNotes, readNote, writeNote } from "./notes";
import { listTasks } from "./tasks";
import { readProjectFile } from "./files";
import { gitBranchChanges, gitCommit, gitDiscard, gitFileDiff, gitLog, gitStage, gitStatus, gitUnstage } from "./sourceControl";
import { ProjectWatcher } from "./watch";
import { listTerminalSessions, readTerminalSession } from "./terminalSessions";
import { addProject, projectList, removeProject } from "./projects";
import { Queen } from "./queen";
import { DEFAULT_MODELS, DICTATION_LANGUAGES, type DictationLanguage } from "../shared/config";
import { downloadSpeechModel, speechModelStatus, startDictation, stopDictation } from "./dictation";
import { join } from "node:path";
import { SkillStore } from "./skills";
import { applyWindowMaterial } from "./windowMaterial";
import { linkPreview } from "./linkPreview";
import { noticeFor, type AttentionReason, type Viewing } from "./notices";

const DEV_SERVER_PORT = 5173;
const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;

// Check if Vite dev server is running for HMR
async function getMainViewUrl(): Promise<string> {
  const channel = await Updater.localInfo.channel();
  if (channel === "dev") {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      console.log(`HMR enabled: Using Vite dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    } catch {
      console.log("Vite dev server not running. Run 'hutch run dev:hmr' for HMR support.");
    }
  }
  return "views://mainview/index.html";
}

const config = await loadConfig();
const skills = new SkillStore(join(HIVE_DIR, "skills"));

// Opens the Mac folder picker and returns the chosen folder, or null.
async function pickFolder(startIn: string): Promise<string | null> {
  const [path] = await Utils.openFileDialog({
    startingFolder: startIn,
    canChooseFiles: false,
    canChooseDirectory: true,
    allowsMultipleSelection: false,
  });
  return path || null;
}

// Returns cwd when it's a project in the sidebar, and throws otherwise.
function project(cwd: string): string {
  if (!config.projects.includes(cwd)) throw new Error(`Not a Hive project: ${cwd}`);
  return cwd;
}

// Source control runs in a project, or in a worktree bee's folder. A worktree
// also brings the branch it started from, so its branch diff has a base.
function gitFolder(cwd: string): { cwd: string; base?: string } {
  if (config.projects.includes(cwd)) return { cwd };
  const worktree = bees.list().find((b) => b.worktree?.path === cwd)?.worktree;
  if (!worktree) throw new Error(`Not a Hive project or worktree: ${cwd}`);
  return { cwd, base: worktree.base };
}

// The folder for notes or docs, from the settings.
function notesRoot(kind: NotesKind): string {
  return kind === "notes" ? config.notesDir : config.docsDir;
}
const engines = { claude: claudeEngine, codex: codexEngine, ollama: ollamaEngine, opencode: opencodeEngine };

// Requests the UI can make. Bee changes go back as "beeUpdated" messages.
const rpc = BrowserView.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {
      terminalOpen: ({ id, cwd, cols, rows }) => terminals.open(id, gitFolder(cwd).cwd, { cols, rows }),
      terminalWrite: ({ id, data }) => terminals.write(id, data),
      terminalResize: ({ id, cols, rows }) => terminals.resize(id, { cols, rows }),
      terminalClose: ({ id }) => terminals.close(id),
      // Each provider with the models the user's account can use.
      // Logs what it found, so an empty model picker is easy to debug.
      listProviders: async () => {
        const providers = await Promise.all(
          Object.values(engines).map(async (e) => {
            try {
              return { id: e.id, name: e.name, models: await e.listModels() };
            } catch (err) {
              return { id: e.id, name: e.name, models: [], error: err instanceof Error ? err.message : String(err) };
            }
          }),
        );
        console.log(
          "listProviders:",
          providers.map((p) => `${p.name} has ${p.models.length} models`).join(", "),
        );
        return providers;
      },
      listProjects: () => projectList(config),
      getSettings: () => config,
      saveSettings: async (change) => {
        const saved = await changeSettings(config, change);
        applyWindowMaterial(mainWindow, saved);
        if (!saved.autoLearnSkills) bees.stopSkillLearning();
        settleIdle(); // a shorter idle time applies right away
        return saved;
      },
      listSkills: () => skills.list(),
      saveSkill: ({ id, edit }) => {
        const saved = skills.update(id, edit);
        rpc.send.skillsChanged({});
        return saved;
      },
      pickFolder: ({ startIn }) => pickFolder(startIn),
      // Opens the folder picker in the projects folder. Cancelling it leaves
      // the list as it was.
      addProject: async () => {
        const path = await pickFolder(config.projectsDir);
        return path ? watched(await addProject(config, path)) : projectList(config);
      },
      removeProject: async ({ path }) => watched(await removeProject(config, path)),
      listBees: () => bees.list(),
      openQueen: () => queen.open(),
      // Sessions from the terminal, minus the ones Hive itself runs or already opened.
      listTerminalSessions: async ({ cwd }) => {
        const known = new Set(bees.list().map((b) => b.providerSessionId));
        return (await listTerminalSessions(cwd)).filter((s) => !known.has(s.sessionId));
      },
      openTerminalSession: async ({ cwd, sessionId, title }) =>
        bees.importSession(
          cwd,
          sessionId,
          title,
          await readTerminalSession(cwd, sessionId),
          config.defaultModel,
          config.defaultAccess,
        ),
      // Returns what Hive knows now, and asks for fresh numbers (at most
      // once a minute), which arrive a moment later as "limitsUpdated".
      listLimits: () => {
        void bees.refreshLimits();
        return bees.listLimits();
      },
      refreshLimits: () => bees.refreshLimits(true),
      createBee: ({ cwd, provider, model, effort, access, worktree, todos }) =>
        bees.create(cwd, provider, model, { effort, access, worktree, todos }),
      mergeBee: ({ beeId }) => bees.merge(beeId),
      archiveBee: ({ beeId }) => bees.archive(beeId),
      unarchiveBee: ({ beeId }) => bees.unarchive(beeId),
      settleBee: ({ beeId }) => bees.settle(beeId),
      unsettleBee: ({ beeId }) => bees.unsettle(beeId),
      pinBee: ({ beeId, pinned }) => bees.pin(beeId, pinned),
      // Saves the transcript and shows the file in Finder.
      exportBee: async ({ beeId }) => {
        const bee = bees.find(beeId);
        if (!bee) throw new Error(`No bee with id ${beeId}`);
        const path = await exportTranscript(bee, engines[bee.provider].name);
        Utils.showItemInFolder(path);
        return path;
      },
      deleteBee: ({ beeId }) => bees.delete(beeId),
      // Attachments are saved first, so the transcript and the engines
      // work with files instead of large base64 strings. Images go to the
      // engine as images. Other files, like PDFs, go in as paths in the text.
      sendMessage: async ({ beeId, text, images = [] }) => {
        const saved = await Promise.all(images.filter(isImageUpload).map(saveImage));
        const files = await Promise.all(images.filter((upload) => !isImageUpload(upload)).map(saveFile));
        return await bees.submit(beeId, withFilePaths(text, files), saved);
      },
      rewindBee: ({ beeId, index }) => bees.rewind(beeId, index),
      readImage: ({ path }) => readImageDataUrl(path),
      setModel: ({ beeId, model }) => bees.setModel(beeId, model),
      setEffort: ({ beeId, effort }) => bees.setEffort(beeId, effort ?? undefined),
      setAccess: ({ beeId, access }) => bees.setAccess(beeId, access),
      switchProvider: ({ beeId, provider, model }) => bees.switchProvider(beeId, provider, model),
      compactContext: ({ beeId, instructions }) => bees.compact(beeId, instructions),
      listCommands: async (params) =>
        "beeId" in params
          ? bees.listCommands(params.beeId)
          : mergeCommands(params.provider, await engines[params.provider].listCommands?.(params.cwd) ?? []),
      refreshContext: ({ beeId }) => bees.refreshContext(beeId),
      interrupt: ({ beeId }) => bees.interrupt(beeId),
      openExternal: ({ url }) => {
        Utils.openExternal(url);
      },
      linkPreview: ({ url }) => linkPreview(url),
      // Runs the editor from the settings, like `zed <path>`. Falls back to
      // macOS `open` when that command isn't installed.
      openInEditor: ({ path }) => {
        const editor = which(config.editor);
        Bun.spawn(editor ? [editor, path] : ["open", path], { env: process.env });
      },
      // Only for projects in the sidebar, since these run git and gh there.
      listTasks: ({ cwd }) => listTasks(project(cwd)),
      updateTodos: ({ beeId, change }) => bees.updateTodos(beeId, change),
      readProjectFile: ({ cwd, path }) => readProjectFile(gitFolder(cwd).cwd, path),
      gitStatus: ({ cwd }) => gitStatus(gitFolder(cwd).cwd),
      gitBranchChanges: async ({ cwd }) => {
        const folder = gitFolder(cwd);
        return folder.base ? gitBranchChanges(folder.cwd, folder.base) : [];
      },
      gitFileDiff: ({ cwd, change, list }) => {
        const folder = gitFolder(cwd);
        return gitFileDiff(folder.cwd, change, list, folder.base);
      },
      gitStage: ({ cwd, paths }) => gitStage(gitFolder(cwd).cwd, paths),
      gitUnstage: ({ cwd, paths }) => gitUnstage(gitFolder(cwd).cwd, paths),
      gitDiscard: ({ cwd, changes }) => gitDiscard(gitFolder(cwd).cwd, changes),
      gitCommit: ({ cwd, message }) => gitCommit(gitFolder(cwd).cwd, message),
      gitLog: ({ cwd }) => gitLog(gitFolder(cwd).cwd),
      // Notes and docs live in the folders from the settings. The UI only
      // names which one, so it can't point these at other folders.
      listNotes: ({ kind }) => listNotes(notesRoot(kind)),
      readNote: ({ kind, path }) => readNote(notesRoot(kind), path),
      writeNote: ({ kind, path, content }) => writeNote(notesRoot(kind), path, content),
      createNote: ({ kind, path }) => createNote(notesRoot(kind), path),
      deleteNote: ({ kind, path }) => deleteNote(notesRoot(kind), path),
      createFolder: ({ kind, path }) => createFolder(notesRoot(kind), path),
      deleteFolder: ({ kind, path }) => deleteFolder(notesRoot(kind), path),
      answerPermission: ({ beeId, requestId, answer }) =>
        bees.answerPermission(beeId, requestId, answer),
      speechModelStatus: () => speechModelStatus(Object.keys(DICTATION_LANGUAGES) as DictationLanguage[]),
      downloadSpeechModel: ({ language }) =>
        downloadSpeechModel(language, (fraction) => rpc.send.speechModelProgress({ language, fraction })),
      startDictation: ({ id }) =>
        startDictation(config.dictationLanguage, config.dictationWords, (event) =>
          rpc.send.dictationEvent({ id, event }),
        ),
      stopDictation: () => stopDictation(),
    },
    messages: {
      viewingBee: ({ beeId }) => {
        viewing.beeId = beeId;
        seeViewed();
      },
      markSeen: ({ beeIds }) => beeIds.forEach((id) => bees.markSeen(id)),
    },
  },
});

// File changes in any project go to the UI, so its lists stay fresh.
const watcher = new ProjectWatcher((change) => rpc.send.projectChanged(change));
watcher.sync(config.projects);

// Watches the projects in a new project list and passes the list on.
function watched<T>(projects: T): T {
  watcher.sync(config.projects);
  return projects;
}

const terminals = new Terminals((event) => rpc.send.terminalEvent(event));
process.on("exit", () => terminals.closeAll());

// What the user sees, so Hive skips notices for the session already on screen.
// The window opens focused; the UI reports the open session.
const viewing: Viewing = { focused: true, beeId: null };

// A session on screen in a focused window counts as seen, so its turns
// leave the attention inbox.
function seeViewed() {
  if (viewing.focused && viewing.beeId) bees.markSeen(viewing.beeId);
}

// Shows a macOS notice when a bee finishes, waits for an answer, or fails.
function notify(bee: Bee, reason: AttentionReason) {
  if (!config.notifications) return;
  const notice = noticeFor(bee, reason, viewing);
  if (notice) Utils.showNotification(notice);
}

// Bees are saved in ~/.hive/hive.db. Every change is pushed to the UI.
// The Queen hooks in: its session setup, its free reads, and reports about
// the bees it started.
const bees: BeeManager = new BeeManager(engines, new BeeStore(DB_PATH), {
  onBee: (bee) => rpc.send.beeUpdated(bee),
  onDraft: (beeId, text) => rpc.send.beeDraft({ beeId, text }),
  onBeeDeleted: (beeId) => rpc.send.beeDeleted({ beeId }),
  onLimits: (limits) => rpc.send.limitsUpdated(limits),
  onAttention: (bee, reason) => {
    queen.report(bee, reason);
    notify(bee, reason);
    seeViewed();
  },
  extrasFor: (bee) => (bee.role === "queen" ? queen.extras() : undefined),
  autoCompactTokens: () => config.autoCompactTokens,
  autoAnswer: (bee, request) => queen.autoAnswer(bee, request),
  autoLearnSkills: () => config.autoLearnSkills,
  onSkillsChanged: () => rpc.send.skillsChanged({}),
}, skills);

// Plan use from other apps on the account: read it once at start.
void bees.refreshLimits();

// Idle sessions settle by themselves. Checked once the window exists, then
// every five minutes. Settling tells the UI, which needs the window's RPC.
function settleIdle() {
  bees.autoSettle(config.autoSettleHours);
}

const queen: Queen = new Queen({
  bees,
  config,
  defaultCodexModel: async () => DEFAULT_MODELS.codex,
  defaultOllamaModel: async () => {
    const models = await ollamaEngine.listModels();
    const model = models.find((m) => m.id === DEFAULT_MODELS.ollama) ?? models[0];
    if (!model) throw new Error("No local coding models found. Run ollama pull qwen3.5:4b first.");
    return model.id;
  },
  onProjects: (projects) => rpc.send.projectsUpdated(watched(projects)),
});


setUpMenu();
const url = await getMainViewUrl();

const mainWindow = new BrowserWindow({
  title: "Hive",
  url,
  rpc,
  // Hidden title bar with the traffic lights inset into the app's own top bar.
  titleBarStyle: "hiddenInset",
  transparent: process.platform === "darwin",
  frame: { width: 1440, height: 900, x: 120, y: 80 },
});
applyWindowMaterial(mainWindow, config);
mainWindow.on("close", () => terminals.closeAll());
mainWindow.on("focus", () => {
  viewing.focused = true;
  seeViewed();
});
mainWindow.on("blur", () => { viewing.focused = false; });

settleIdle();
setInterval(settleIdle, 5 * 60 * 1000);
