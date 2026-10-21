import { existsSync, mkdirSync, readdirSync, statSync, symlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import type { Bee, Block, PermissionAnswer, PermissionRequest, Project } from "../shared/bee";
import type { BeeManager } from "./beeManager";
import type { HiveTool, SessionExtras } from "./engines/types";
import { canMakeWorktree } from "./git";
import { HIVE_DIR, type Config } from "./home";
import { addProject } from "./projects";
import { DEFAULT_MODELS } from "../shared/config";
import type { AttentionReason } from "./notices";

// The Queen's own instructions file. Hive creates it once and never changes
// it again, so the user can add their own rules for the Queen there. Codex
// reads AGENTS.md instead, so that name links to the same file.
const QUEEN_NOTES = join(HIVE_DIR, "CLAUDE.md");
const QUEEN_NOTES_CODEX = join(HIVE_DIR, "AGENTS.md");

// Tools that only read. The Queen may use them anywhere without asking,
// so it can look at every project. Anything else still asks the user.
const READ_ONLY_TOOLS = new Set(["Read", "Glob", "Grep", "LS"]);

// How much of a bee's transcript the Queen sees in a report or read_bee.
const SNIPPET_CHARS = 800;

type QueenOptions = {
  bees: BeeManager;
  config: Config;
  defaultCodexModel: () => Promise<string>; // Codex has no aliases, so this asks its model list
  defaultOllamaModel: () => Promise<string>;
  onProjects: (projects: Project[]) => void; // the sidebar's project list changed
};

// The Queen: the main agent the user talks to. It lives in ~/.hive, can read
// every project, and works through worker bees, which it starts and steers
// with Hive's tools. Hive reports back to it when one of its bees finishes a
// turn or needs the user.
export class Queen {
  constructor(private opts: QueenOptions) {
    if (!existsSync(QUEEN_NOTES)) {
      Bun.write(
        QUEEN_NOTES,
        "# Notes for the Queen\n\nAdd your own instructions for the Queen here.\n",
      );
    }
    if (!existsSync(QUEEN_NOTES_CODEX)) symlinkSync("CLAUDE.md", QUEEN_NOTES_CODEX);
  }

  // Returns the Queen's bee, creating it the first time.
  open(): Bee {
    const existing = this.opts.bees.list().find((b) => b.role === "queen");
    if (existing) return existing;
    return this.opts.bees.create(HIVE_DIR, "claude", this.opts.config.defaultModel, {
      role: "queen",
      title: "Queen Bee",
      access: this.opts.config.defaultAccess,
    });
  }

  // The Queen's session setup: its rules, its tools, and the notes and docs
  // folders, which it may write to without asking.
  extras(): SessionExtras {
    const { config } = this.opts;
    return {
      instructions: queenInstructions(config),
      tools: this.tools(),
      extraDirs: [config.notesDir, config.docsDir],
    };
  }

  // Lets the Queen read anywhere without a prompt. Returns undefined for
  // everything else, so the user is asked as usual.
  autoAnswer(bee: Bee, request: PermissionRequest): PermissionAnswer | undefined {
    if (bee.role === "queen" && READ_ONLY_TOOLS.has(request.toolName)) return "allow";
    return undefined;
  }

  // Tells the Queen about a bee it started: it finished a turn, it waits
  // for the user, or it failed. Bees the user started on their own are not reported.
  report(bee: Bee, reason: AttentionReason) {
    if (bee.startedBy !== "queen") return;
    const queen = this.opts.bees.list().find((b) => b.role === "queen");
    if (!queen) return;

    const who = `Bee "${bee.title}" (id ${bee.id}) in ${basename(bee.cwd)}`;
    const text =
      reason === "permission"
        ? `${who} is waiting for the user to allow: ${bee.permissionRequests.at(-1)?.title}. Tell the user to open its tab.`
        : reason === "failed"
        ? `${who} stopped with an error before its turn finished. Its last message:\n${lastText(bee.blocks)}`
        : `${who} finished its turn. Its last message:\n${lastText(bee.blocks)}`;
    this.opts.bees.send(queen.id, text, "report");
  }

  // The tools the Queen gets. Each returns plain text for the model to read.
  private tools(): HiveTool[] {
    const { bees, config } = this.opts;

    return [
      hiveTool(
        "list_projects",
        "List the project folders in the projects folder, and the projects added to Hive's sidebar.",
        {},
        async () => {
          const folders = readdirSync(config.projectsDir, { withFileTypes: true })
            .filter((e) => e.isDirectory() && !e.name.startsWith("."))
            .map((e) => join(config.projectsDir, e.name));
          const all = [...new Set([...config.projects, ...folders])];
          return all
            .map((path) => {
              const count = bees.list().filter((b) => b.cwd === path && b.role === "worker").length;
              const added = config.projects.includes(path) ? ", in sidebar" : "";
              return `${basename(path)}: ${path} (${count} sessions${added})`;
            })
            .join("\n");
        },
      ),

      hiveTool(
        "create_project",
        "Create a new, empty project folder in the projects folder, run git init in it, and add it to the sidebar. " +
          "Ask the user before you call this.",
        {
          name: z
            .string()
            .regex(/^[\w.-]+$/)
            .describe("Folder name, like dsa-notes. Letters, numbers, - _ . only."),
        },
        async ({ name }) => {
          const path = join(config.projectsDir, name);
          if (existsSync(path)) throw new Error(`${path} already exists.`);
          mkdirSync(path, { recursive: true });
          Bun.spawnSync(["git", "init", "-q"], { cwd: path });
          this.opts.onProjects(await addProject(config, path));
          return `Created ${path} and added it to the sidebar.`;
        },
      ),

      hiveTool(
        "start_bee",
        "Start a worker bee: a new coding session in a project folder, with a task. " +
          "It starts in Auto permission mode and runs on its own; Hive reports to you when it finishes a turn or needs the user. Returns the bee's id.",
        {
          project_path: z.string().describe("Absolute path of the project folder."),
          task: z
            .string()
            .describe("The full task for the bee. It can't see this chat, so include all context."),
          provider: z
            .enum(["claude", "codex", "ollama", "opencode"])
            .optional()
            .describe(
              "Which provider runs the bee: claude, codex, ollama (a downloaded local model), or opencode (models from the user's OpenCode login, like Zen and Go). Defaults to ollama when the Queen is local, otherwise claude.",
            ),
          model: z
            .string()
            .optional()
            .describe(
              `Model id. Omit to use the default: Claude ${config.defaultModel}, Codex GPT-6.1-Sol, Ollama the Queen’s local model or an installed model (preferring ${DEFAULT_MODELS.ollama}), OpenCode ${DEFAULT_MODELS.opencode}. OpenCode ids look like provider/model, for example opencode-go/kimi-k2.`,
            ),
          worktree: z
            .boolean()
            .optional()
            .describe(
              "Work on a new branch in its own folder, so the user's main folder stays untouched. " +
                "Defaults to true for git projects with commits. Use false for a brand new project.",
            ),
        },
        async ({ project_path, task, provider, model, worktree }) => {
          if (!existsSync(project_path) || !statSync(project_path).isDirectory()) {
            throw new Error(`${project_path} is not a folder.`);
          }
          if (!config.projects.includes(project_path))
            this.opts.onProjects(await addProject(config, project_path));
          const queen = this.open();
          const engine = provider ?? (queen.provider === "ollama" ? "ollama" : "claude");
          const chosen =
            model ??
            (engine === "claude" ? config.defaultModel
              : engine === "ollama" ? (queen.provider === "ollama" ? queen.model : await this.opts.defaultOllamaModel())
              : engine === "opencode" ? (queen.provider === "opencode" ? queen.model : DEFAULT_MODELS.opencode)
              : await this.opts.defaultCodexModel());
          const ownBranch = worktree ?? canMakeWorktree(project_path);
          const bee = bees.create(project_path, engine, chosen, {
            startedBy: "queen",
            worktree: ownBranch,
          });
          bees.send(bee.id, task);
          const where = bee.worktree ? ` on branch ${bee.worktree.branch}` : "";
          return `Started bee ${bee.id} in ${basename(project_path)}${where}.`;
        },
      ),

      hiveTool(
        "list_bees",
        "List all worker bees with their id, project, title and status.",
        {},
        async () => {
          const workers = bees.list().filter((b) => b.role === "worker" && !b.archived);
          if (workers.length === 0) return "No bees yet.";
          return workers
            .map((b) => {
              const branch = b.worktree ? ` | branch ${b.worktree.branch}` : "";
              return `${b.id} | ${basename(b.cwd)} | ${b.title} | ${status(b)} | started by ${b.startedBy}${branch}`;
            })
            .join("\n");
        },
      ),

      hiveTool(
        "read_bee",
        "Read a bee's status and its last few transcript entries.",
        {
          bee_id: z.string(),
          last: z
            .number()
            .int()
            .min(1)
            .max(20)
            .optional()
            .describe("How many entries. Defaults to 6."),
        },
        async ({ bee_id, last }) => {
          const bee = worker(bees, bee_id);
          const entries = bee.blocks
            .slice(-(last ?? 6))
            .map(describeBlock)
            .join("\n\n");
          return `${bee.title} in ${bee.cwd}\nStatus: ${status(bee)}\n\n${entries}`;
        },
      ),

      hiveTool(
        "message_bee",
        "Send a message to a bee. If it is working, this steers it right away.",
        { bee_id: z.string(), text: z.string() },
        async ({ bee_id, text }) => {
          bees.send(worker(bees, bee_id).id, text);
          return "Sent.";
        },
      ),

      hiveTool(
        "stop_bee",
        "Stop a bee's current turn. The bee keeps its conversation and can be messaged again.",
        { bee_id: z.string() },
        async ({ bee_id }) => {
          bees.interrupt(worker(bees, bee_id).id);
          return "Stopped.";
        },
      ),

      hiveTool(
        "merge_bee",
        "Merge a bee's branch into the branch it started from, then remove its worktree and archive it. " +
          "Only call this when the user asked you to merge.",
        { bee_id: z.string() },
        async ({ bee_id }) => bees.merge(worker(bees, bee_id).id),
      ),
    ];
  }
}

// The Queen's rules, added to its system prompt. They name the folders from
// the settings, so they are built on every session start.
function queenInstructions(config: Config): string {
  return `
# You are the Queen of Hive

Hive is the user's desktop app for running coding agents. You are the main agent the user talks to.
Your home folder is ${HIVE_DIR}. The user's projects are in ${config.projectsDir}.

## How you work
- You do the thinking and planning with the user. Worker bees do the coding. Use start_bee to give a bee a task in a project folder. Write the task so a bee with no other context can do it.
- You can read any project to understand it. Don't edit files in projects yourself; give that work to a bee.
- Small writing jobs you do yourself: notes go in ${config.notesDir}, longer documents in ${config.docsDir}, as Markdown files in sensible subfolders (like notes/dsa/two-pointers.md).
- Before you create a project folder with create_project, ask the user once and wait for a yes.
- Messages that start with "[Hive]" come from Hive, not the user. They tell you a bee finished a turn or needs the user. Tell the user in one or two sentences what happened, then wait. Don't give the bee its next task unless the user asked you to.
- For existing projects, bees work on their own branch in a worktree. When a bee is done, tell the user they can review its changes in the bee's tab. Merge with merge_bee only when the user says so. Never push.
- Keep answers short and plain.
`.trim();
}

// Wraps a tool so `run` gets arguments typed from its zod shape.
function hiveTool<S extends z.ZodRawShape>(
  name: string,
  description: string,
  input: S,
  run: (args: z.infer<z.ZodObject<S>>) => Promise<string>,
): HiveTool {
  return { name, description, input, run: (args) => run(args as z.infer<z.ZodObject<S>>) };
}

// Finds a worker bee by id, or throws a clear error the Queen can read.
function worker(bees: BeeManager, beeId: string): Bee {
  const bee = bees.find(beeId);
  if (!bee || bee.role !== "worker") throw new Error(`No bee with id ${beeId}. Use list_bees.`);
  return bee;
}

// A bee's status in a few words.
function status(bee: Bee): string {
  if (bee.permissionRequests.length > 0) return "waiting for the user's permission";
  return bee.busy ? "working" : "idle, waiting for a message";
}

// The bee's last text message, cut short, for a report.
function lastText(blocks: Block[]): string {
  const text = blocks.findLast((b) => b.kind === "text");
  return text && text.kind === "text" ? cut(text.text) : "(no text)";
}

// One transcript entry as a short line of text, for read_bee.
function describeBlock(b: Block): string {
  switch (b.kind) {
    case "user":
      return `User: ${cut(b.text)}`;
    case "text":
      return `Bee: ${cut(b.text)}`;
    case "tool":
      return `Tool ${b.name}: ${cut(JSON.stringify(b.input), 200)}${b.isError ? " (failed)" : ""}`;
    case "note":
    case "report":
      return `Note: ${cut(b.text)}`;
  }
}

function cut(text: string, max = SNIPPET_CHARS): string {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}
