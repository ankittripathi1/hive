import { watch, type FSWatcher } from "node:fs";

// What changed in a project folder since the last report. `tasks` is true
// when a file under tasks/ changed, so the UI reloads the Tatr list too.
export type ProjectChange = { cwd: string; tasks: boolean };

// Changes in a burst, like a save or a checkout, become one report.
const QUIET_MS = 300;

// Inside .git only these matter: the index (stage, unstage), HEAD and refs
// (commit, checkout). Object writes would fire on every commit for nothing.
function ignored(file: string) {
  if (file.split("/").includes("node_modules")) return true;
  if (file === ".git" || !file.startsWith(".git/")) return false;
  return !(file === ".git/index" || file === ".git/HEAD" || file.startsWith(".git/refs/"));
}

// Watches each project folder and reports changes, at most once per quiet
// period. Call sync() with the current project list whenever it changes.
export class ProjectWatcher {
  private watchers = new Map<string, FSWatcher>();
  private pending = new Map<string, boolean>(); // cwd -> tasks changed

  constructor(private onChange: (change: ProjectChange) => void) {}

  sync(projects: string[]) {
    for (const [cwd, watcher] of this.watchers) {
      if (projects.includes(cwd)) continue;
      watcher.close();
      this.watchers.delete(cwd);
    }
    for (const cwd of projects) {
      if (this.watchers.has(cwd)) continue;
      try {
        const watcher = watch(cwd, { recursive: true }, (_event, file) => {
          const name = file?.toString() ?? "";
          if (!ignored(name)) this.report(cwd, name.startsWith("tasks/"));
        });
        // A deleted folder errors once. Drop it; the next sync tries again.
        watcher.on("error", () => {
          watcher.close();
          this.watchers.delete(cwd);
        });
        this.watchers.set(cwd, watcher);
      } catch (error) {
        console.error(`watch: can't watch ${cwd}:`, error);
      }
    }
  }

  private report(cwd: string, tasks: boolean) {
    if (this.pending.has(cwd)) {
      if (tasks) this.pending.set(cwd, true);
      return;
    }
    this.pending.set(cwd, tasks);
    setTimeout(() => {
      const changed = this.pending.get(cwd) ?? false;
      this.pending.delete(cwd);
      this.onChange({ cwd, tasks: changed });
    }, QUIET_MS);
  }
}
