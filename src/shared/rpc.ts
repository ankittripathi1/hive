import type { RPCSchema } from "electrobun/view";
import type { BeeEvent } from "../bun/engines/types";

export type HiveRPC = {
  bun: RPCSchema<{
    requests: {
      startBee: { params: { cwd: string; model: string; task: string }; response: { beeId: string } }
      sendToBee: { params: { beeId: string; text: string }; response: void };
      stopBee: { params: { beeId: string }; response: void };
    };
    messages: {};
  }>;
  webview: RPCSchema<{
    requests: {};
    messages: {
      beeEvent: { beeId: string; event: BeeEvent }
    }
  }>;
}
