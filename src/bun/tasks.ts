import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { Task, TaskSourceId, TaskSourceResult } from "../shared/tasks";
import { which } from "./shellPath";

// What a source found. `partial` means it stopped at a limit and has more.
type Listing = { tasks: Task[]; partial?: boolean };

// One place a project's tasks come from. `list` returns null when the source
// doesn't apply to the project, like a folder with no tasks/ or no GitHub
// remote. It throws when the source applies but fails, so the UI can say why.
type TaskSource = {
  id: TaskSourceId;
  name: string;
  list: (cwd: string) => Promise<Listing | null>;
};

// Every source Hive knows, in the order the UI shows them.
const SOURCES: TaskSource[] = [
  {
    id: "tatr",
    name: "Tatr tasks",
    list: async (cwd) => {
      const tasks = await listTatrTasks(cwd);
      return tasks && { tasks };
    },
  },
  { id: "github", name: "GitHub issues", list: listGithubIssues },
];

// gh can wait on the network for a long time. After this, Hive gives up.
const GH_TIMEOUT_MS = 20_000;
// GitHub returns the newest issues first. Open ones matter most, so Hive
// asks for many of those and only the latest closed ones.
const GH_OPEN_LIMIT = 200;
const GH_CLOSED_LIMIT = 50;

// Lists every source that applies to the project, each with its tasks or its
// error. Sources run in parallel, so a slow GitHub doesn't hold up Tatr.
export async function listTasks(cwd: string): Promise<TaskSourceResult[]> {
  const results = await Promise.all(
    SOURCES.map(async (source): Promise<TaskSourceResult | null> => {
      try {
        const listing = await source.list(cwd);
        if (!listing) return null;
        const result: TaskSourceResult = { source: source.id, name: source.name, tasks: sortTasks(listing.tasks) };
        if (listing.partial) result.partial = true;
        return result;
      } catch (error) {
        console.error(`listTasks: ${source.name} failed in ${cwd}:`, error);
        return { source: source.id, name: source.name, tasks: [], error: errorText(error) };
      }
    }),
  );
  return results.filter((r) => r !== null);
}

// Open tasks first. Then "ready-for-agent", then "needs-triage", then the
// rest. Then higher priority, then newer. Tatr ids are timestamps and issue
// ids are numbers, so a numeric-aware compare puts newer ones first for both.
function sortTasks(tasks: Task[]): Task[] {
  return tasks.toSorted(
    (a, b) =>
      Number(b.open) - Number(a.open) ||
      triageRank(a) - triageRank(b) ||
      (b.priority ?? 0) - (a.priority ?? 0) ||
      b.id.localeCompare(a.id, undefined, { numeric: true }),
  );
}

// Lower comes first: work an agent can pick up, then work to triage.
function triageRank(task: Task): number {
  if (task.tags.includes("ready-for-agent")) return 0;
  if (task.tags.includes("needs-triage")) return 1;
  return 2;
}

// ---- Tatr ----

// Parses one Tatr TASK.md: a "# title" line, then "- KEY: value" lines, then
// the body. Tatr treats every status except CLOSED as open, and so does Hive.
export function parseTatrTask(id: string, text: string): Task {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;

  const heading = lines[i]?.match(/^#\s+(.*)$/);
  if (heading) i++;

  // Fields may follow blank lines after the title. The first line that is
  // not a field ends them, and the body starts there.
  const fields = new Map<string, string>();
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      if (fields.size > 0) break;
      continue;
    }
    const field = line.match(/^-\s+([A-Za-z_]+):\s*(.*)$/);
    if (!field) break;
    fields.set(field[1].toUpperCase(), field[2].trim());
  }

  const priority = Number.parseInt(fields.get("PRIORITY") ?? "", 10);
  return {
    source: "tatr",
    id,
    title: heading?.[1].trim() || id,
    open: (fields.get("STATUS") ?? "OPEN").toUpperCase() !== "CLOSED",
    priority: Number.isNaN(priority) ? undefined : priority,
    tags: (fields.get("TAGS") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    body: lines.slice(i).join("\n").trim(),
  };
}

// Reads tasks/<id>/TASK.md for every task folder. Folders without a TASK.md
// are skipped. Null when there is no tasks/ folder or no task in it.
export async function listTatrTasks(cwd: string): Promise<Task[] | null> {
  const dir = join(cwd, "tasks");
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }

  const tasks = await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !e.name.startsWith("."))
      .map(async (e) => {
        try {
          return parseTatrTask(e.name, await readFile(join(dir, e.name, "TASK.md"), "utf8"));
        } catch (error) {
          if (isMissing(error)) return null;
          throw error;
        }
      }),
  );
  const found = tasks.filter((t) => t !== null);
  return found.length > 0 ? found : null;
}

// ---- GitHub ----

// The fields Hive asks gh for, checked so a gh update can't feed the UI bad data.
const GhIssues = z.array(
  z.object({
    number: z.number(),
    title: z.string(),
    state: z.string(),
    body: z.string().nullable(),
    url: z.string(),
    labels: z.array(z.object({ name: z.string() })),
  }),
);

// Lists the repo's issues through the user's own gh login, so Hive needs no
// token. Null when no remote points at github.com.
export async function listGithubIssues(cwd: string): Promise<Listing | null> {
  const remotes = await run(["git", "remote", "-v"], cwd);
  if (remotes.code !== 0 || !/github\.com[:/]/.test(remotes.out)) return null;

  const gh = which("gh");
  if (!gh) throw new Error("Install the GitHub CLI (gh) and run gh auth login to see this repo's issues.");

  const [open, closed] = await Promise.all([
    ghIssues(gh, cwd, "open", GH_OPEN_LIMIT),
    ghIssues(gh, cwd, "closed", GH_CLOSED_LIMIT),
  ]);
  // Closed issues are always a sample, so only missing open ones count as partial.
  return { tasks: [...open.tasks, ...closed.tasks], partial: open.partial };
}

// Runs one `gh issue list` and turns its JSON into tasks. It asks for one
// more than `limit`, so it can tell when there are more.
async function ghIssues(gh: string, cwd: string, state: "open" | "closed", limit: number): Promise<Listing> {
  const result = await run(
    [gh, "issue", "list", "--state", state, "--limit", String(limit + 1), "--json", "number,title,state,body,url,labels"],
    cwd,
  );
  if (result.code !== 0) throw new Error(result.err.trim() || `gh exited with code ${result.code}`);

  const issues = GhIssues.parse(JSON.parse(result.out));
  const tasks = issues.slice(0, limit).map((issue): Task => ({
    source: "github",
    id: String(issue.number),
    title: issue.title,
    open: issue.state.toUpperCase() === "OPEN",
    tags: issue.labels.map((l) => l.name),
    body: issue.body?.trim() ?? "",
    url: issue.url,
  }));
  return { tasks, partial: issues.length > limit };
}

// Runs a command without a shell. gh is told never to prompt, since nobody
// can answer it here, and the command is killed after GH_TIMEOUT_MS.
async function run(cmd: string[], cwd: string) {
  const signal = AbortSignal.timeout(GH_TIMEOUT_MS);
  const proc = Bun.spawn(cmd, {
    cwd,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, GH_PROMPT_DISABLED: "1", NO_COLOR: "1" },
    signal,
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (signal.aborted) throw new Error(`${cmd[0].split("/").at(-1)} took longer than ${GH_TIMEOUT_MS / 1000}s. Check your network and refresh.`);
  return { out, err, code };
}

// ---- Helpers ----

// True for "file or folder not found" errors.
function isMissing(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

// A short message for the UI.
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
