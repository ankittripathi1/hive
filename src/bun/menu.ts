import { ApplicationMenu, Utils } from "electrobun/main";
import { LOG_DIR } from "./log";

// Hive's menu bar. On macOS a web view only gets the standard editing
// shortcuts (⌘C, ⌘V, ⌘X, ⌘A, ⌘Z) through the app's Edit menu, so without
// this menu nothing could be pasted into the message box. The roles map to
// the native text actions.
export function setUpMenu() {
  ApplicationMenu.setApplicationMenu([
    {
      submenu: [
        { role: "about" },
        { type: "divider" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "showAll" },
        { type: "divider" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "divider" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "pasteAndMatchStyle" },
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }, { role: "toggleFullScreen" }, { type: "divider" }, { role: "close" }],
    },
    {
      label: "Help",
      submenu: [{ label: "Show Logs", action: "show-log" }]
    }
  ]);

  ApplicationMenu.on("application-menu-clicked", (event) => {
    const { action } = (event as { data: { action: string } }).data;
    if (action === "show-log") Utils.openPath(LOG_DIR)
  })
}
