import { BrowserView, BrowserWindow, Updater } from "electrobun/main";
import type { HiveRPC } from "../shared/rpc";
import { claudeEngine } from "./engines/claude-cli";
import { BeeManager } from "./beeManager";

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

const engines = { claude: claudeEngine };

// Requests the UI can make. Bee changes go back as "beeUpdated" messages.
const rpc = BrowserView.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {
      listProviders: () =>
        Promise.all(
          Object.values(engines).map(async (e) => ({ id: e.id, name: e.name, models: await e.listModels() })),
        ),
      listBees: () => bees.list(),
      createBee: ({ cwd, provider, model }) => bees.create(cwd, provider, model),
      sendMessage: ({ beeId, text }) => bees.send(beeId, text),
      setModel: ({ beeId, model }) => bees.setModel(beeId, model),
      interrupt: ({ beeId }) => bees.interrupt(beeId),
    },
    messages: {},
  },
});

// Every bee change is pushed to the UI.
const bees = new BeeManager(engines, (bee) => rpc.send.beeUpdated(bee));

const url = await getMainViewUrl();

new BrowserWindow({
  title: "Hive",
  url,
  rpc,
  frame: { width: 1100, height: 750, x: 200, y: 200 },
})
