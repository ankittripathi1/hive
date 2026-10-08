import type { RPCSchema } from "electrobun/view";
import type { Bee, ProviderId, ProviderInfo } from "./bee";

// The contract between Bun and the UI.
// "bun" = what Bun handles. "webview" = what the UI handles.
export type HiveRPC = {
  bun: RPCSchema<{
    requests: {
      listProviders: { params: {}; response: ProviderInfo[] };
      listBees: { params: {}; response: Bee[] };
      createBee: { params: { cwd: string; provider: ProviderId; model: string }; response: Bee };
      sendMessage: { params: { beeId: string; text: string }; response: void };
      setModel: { params: { beeId: string; model: string }; response: void };
      interrupt: { params: { beeId: string }; response: void };
    };
    messages: {};
  }>;
  webview: RPCSchema<{
    requests: {};
    messages: {
      beeUpdated: Bee;
    };
  }>;
};
