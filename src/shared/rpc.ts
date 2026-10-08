import type { RPCSchema } from "electrobun/view";
import type { Bee, PermissionAnswer, PlanLimits, Project, ProviderId, ProviderInfo } from "./bee";

// The contract between Bun and the UI.
// "bun" = what Bun handles. "webview" = what the UI handles.
export type HiveRPC = {
  bun: RPCSchema<{
    requests: {
      listProviders: { params: {}; response: ProviderInfo[] };
      listProjects: { params: {}; response: Project[] };
      addProject: { params: {}; response: Project[] }; // opens the folder picker
      removeProject: { params: { path: string }; response: Project[] };
      listBees: { params: {}; response: Bee[] };
      openQueen: { params: {}; response: Bee }; // creates the Queen the first time
      listLimits: { params: {}; response: PlanLimits[] };
      createBee: { params: { cwd: string; provider: ProviderId; model: string; worktree: boolean }; response: Bee };
      mergeBee: { params: { beeId: string }; response: string }; // returns what happened, in a sentence
      sendMessage: { params: { beeId: string; text: string }; response: void };
      setModel: { params: { beeId: string; model: string }; response: void };
      interrupt: { params: { beeId: string }; response: void };
      openExternal: { params: { url: string }; response: void }; // opens a link in the default browser
      answerPermission: { params: { beeId: string; requestId: string; answer: PermissionAnswer }; response: void };
    };
    messages: {};
  }>;
  webview: RPCSchema<{
    requests: {};
    messages: {
      beeUpdated: Bee;
      limitsUpdated: PlanLimits;
      projectsUpdated: Project[]; // the Queen added a project
    };
  }>;
};
