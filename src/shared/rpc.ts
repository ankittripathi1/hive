import type { CommandResult } from "./commands";
import type { RPCSchema } from "electrobun/view";
import type {
  Access,
  Bee,
  ImageRef,
  ImageUpload,
  PermissionAnswer,
  PlanLimits,
  Project,
  ProviderId,
  ProviderInfo,
  TerminalSession,
  SlashCommand,
} from "./bee";
import type { Config, DictationEvent, DictationLanguage, SettingsChange, SpeechModelStatus } from "./config";
import type { FileContent, FileDiff } from "./files";
import type { NoteEntry } from "./notes";
import type { HiveSkill, SkillEdit } from "./skills";

// Which folder a notes request is about. Bun maps it to the folder in the settings.
export type NotesKind = "notes" | "docs";

// The contract between Bun and the UI.
// "bun" = what Bun handles. "webview" = what the UI handles.
export type HiveRPC = {
  bun: RPCSchema<{
    requests: {
      listProviders: { params: {}; response: ProviderInfo[] };
      listProjects: { params: {}; response: Project[] };
      getSettings: { params: {}; response: Config };
      saveSettings: { params: SettingsChange; response: Config };
      listSkills: { params: {}; response: HiveSkill[] };
      saveSkill: { params: { id: string; edit: SkillEdit }; response: HiveSkill };
      pickFolder: { params: { startIn: string }; response: string | null }; // the Mac folder picker; null if cancelled
      addProject: { params: {}; response: Project[] }; // opens the folder picker
      removeProject: { params: { path: string }; response: Project[] };
      listBees: { params: {}; response: Bee[] };
      openQueen: { params: {}; response: Bee }; // creates the Queen the first time
      listTerminalSessions: { params: { cwd: string }; response: TerminalSession[] }; // not already in Hive
      openTerminalSession: {
        params: { cwd: string; sessionId: string; title: string };
        response: Bee;
      };
      listLimits: { params: {}; response: PlanLimits[] };
      refreshLimits: { params: {}; response: void }; // asks the providers now, for the refresh button
      createBee: {
        params: {
          cwd: string;
          provider: ProviderId;
          model: string;
          effort?: string;
          access: Access;
          worktree: boolean;
        };
        response: Bee;
      };
      mergeBee: { params: { beeId: string }; response: string }; // returns what happened, in a sentence
      archiveBee: { params: { beeId: string }; response: void };
      unarchiveBee: { params: { beeId: string }; response: void };
      exportBee: { params: { beeId: string }; response: string }; // writes Markdown to Downloads, returns the path
      deleteBee: { params: { beeId: string }; response: void };
      sendMessage: {
        params: { beeId: string; text: string; images?: ImageUpload[] };
        response: CommandResult | void;
      };
      // Cuts the chat back to before the user message at this block index.
      // Returns the message, so the composer can hold it for editing.
      rewindBee: {
        params: { beeId: string; index: number };
        response: { text: string; images: ImageRef[] };
      };
      readImage: { params: { path: string }; response: string }; // a saved attachment, as a data URL
      setModel: { params: { beeId: string; model: string }; response: void };
      setEffort: { params: { beeId: string; effort: string | null }; response: void }; // null: the model's default
      setAccess: { params: { beeId: string; access: Access }; response: void };
      switchProvider: {
        params: { beeId: string; provider: ProviderId; model: string };
        response: void;
      };
      compactContext: { params: { beeId: string; instructions?: string }; response: void };
      listCommands: {
        params: { beeId: string } | { cwd: string; provider: ProviderId };
        response: SlashCommand[];
      };
      refreshContext: { params: { beeId: string }; response: void };
      interrupt: { params: { beeId: string }; response: void };
      openExternal: { params: { url: string }; response: void }; // opens a link in the default browser
      openInEditor: { params: { path: string }; response: void }; // a folder or file, in the user's editor
      listFiles: { params: { cwd: string }; response: string[] };
      readFile: { params: { cwd: string; path: string }; response: FileContent };
      getDiff: { params: { cwd: string; base?: string }; response: FileDiff[] }; // base: compare to this branch
      listNotes: { params: { kind: NotesKind }; response: NoteEntry[] };
      readNote: { params: { kind: NotesKind; path: string }; response: string };
      writeNote: { params: { kind: NotesKind; path: string; content: string }; response: void };
      createNote: { params: { kind: NotesKind; path: string }; response: string }; // returns the final path
      deleteNote: { params: { kind: NotesKind; path: string }; response: void };
      createFolder: { params: { kind: NotesKind; path: string }; response: void };
      deleteFolder: { params: { kind: NotesKind; path: string }; response: void }; // and every note in it
      answerPermission: {
        params: { beeId: string; requestId: string; answer: PermissionAnswer };
        response: void;
      };
      speechModelStatus: { params: {}; response: Record<DictationLanguage, SpeechModelStatus> };
      // Progress arrives as "speechModelProgress" messages.
      downloadSpeechModel: { params: { language: DictationLanguage }; response: SpeechModelStatus };
      // Starts listening with the language and dictionary from the settings.
      // Events arrive as "dictationEvent" messages with the same id.
      startDictation: { params: { id: string }; response: void };
      stopDictation: { params: {}; response: void };
    };
    messages: {};
  }>;
  webview: RPCSchema<{
    requests: {};
    messages: {
      beeUpdated: Bee;
      beeDeleted: { beeId: string };
      limitsUpdated: PlanLimits;
      projectsUpdated: Project[]; // the Queen added a project
      skillsChanged: {}; // background learning or a user edit changed the library
      speechModelProgress: { language: DictationLanguage; fraction: number };
      dictationEvent: { id: string; event: DictationEvent };
    };
  }>;
};
