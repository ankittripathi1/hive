import { ApplicationMenu, Utils } from "electrobun/main";
import { LOG_DIR } from "./log";

// Hive's menu bar. On macOS a web view only gets the standard editing
// shortcuts (⌘C, ⌘V, ⌘X, ⌘A, ⌘Z) through the app's Edit menu, so without
// this menu nothing could be pasted into the message box. The roles map to
// the native text actions.
// Electrobun gives default shortcuts only to the Edit roles, so the app and
// window items set the standard macOS ones (⌘Q, ⌘H, ⌥⌘H, ⌘M, ⌃⌘F) here.
export function setUpMenu() {
  ApplicationMenu.setApplicationMenu([
    {
      submenu: [
        { role: "about" },
        { type: "divider" },
        { role: "hide", accelerator: "Command+H" },
        { role: "hideOthers", accelerator: "Command+Option+H" },
        { role: "showAll" },
        { type: "divider" },
        { role: "quit", accelerator: "Command+Q" },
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
      submenu: [
        { role: "minimize", accelerator: "Command+M" },
        { role: "zoom" },
        { role: "toggleFullScreen", accelerator: "Control+Command+F" },
        { type: "divider" },
        { role: "close" },
      ],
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
