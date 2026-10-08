import { BrowserView, BrowserWindow, Updater } from "electrobun/main";
import type { HiveRPC } from "../shared/rpc";
import { claudeEngine } from "./engines/claude";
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
      // Each provider with the models the user's account can use.
      // Logs what it found, so an empty model picker is easy to debug.
      listProviders: async () => {
        console.log("listProviders: asked by the window");
        const providers = await Promise.all(
          Object.values(engines).map(async (e) => ({ id: e.id, name: e.name, models: await e.listModels() })),
        );
        console.log("listProviders:", providers.map((p) => `${p.name} has ${p.models.length} models`).join(", "));
        return providers;
      },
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
