import { BrowserView, BrowserWindow, Updater } from "electrobun/main";
import type { Bee } from "./engines/types";
import type { HiveRPC } from "../shared/rpc";
import { startClaudeBee } from "./engines/claude-cli";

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
      console.log(
        "Vite dev server not running. Run 'hutch run dev:hmr' for HMR support.",
      );
    }
  }
  return "views://mainview/index.html";
}

// Bees started from the UI, by id.
const bees = new Map<string, Bee>();

// Requests the UI can make. Bee events go back as "beeEvent" messages.
const rpc = BrowserView.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {
      startBee({ cwd, model, task }) {
        const beeId = crypto.randomUUID();
        const bee = startClaudeBee({
          cwd,
          model,
          onEvent: (event) => rpc.send.beeEvent({ beeId, event }),
        });
        bees.set(beeId, bee);
        bee.send(task);
        return { beeId };
      },
      sendToBee({ beeId, text }) {
        bees.get(beeId)?.send(text);
      },
      stopBee({ beeId }) {
        bees.get(beeId)?.stop();
        bees.delete(beeId);
      },
    },
    messages: {},
  },
});

const url = await getMainViewUrl();

new BrowserWindow({
  title: "Hive",
  url,
  rpc,
  frame: { width: 1100, height: 750, x: 200, y: 200 },
})
