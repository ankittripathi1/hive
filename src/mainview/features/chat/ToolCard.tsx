import { useId, useState } from "react";
import {
  ChevronRight,
  FileText,
  Globe,
  Hexagon,
  ListTodo,
  LoaderCircle,
  Search,
  Terminal,
  Wrench,
} from "lucide-react";
import { ToolCall } from "@/shared/assistant-ui/tool-call";
import { cn } from "@/shared/utils";
import type { Block } from "../../../shared/bee";
import { toolChanges } from "../../../shared/toolChanges";
import { CodeDiff } from "@/shared/assistant-ui/code-diff";
import { TerminalBlock } from "@/shared/assistant-ui/terminal-block";

// The "tool" variant of a transcript block.
export type ToolBlock = Extract<Block, { kind: "tool" }>;

// Reads one string field from an unknown tool input. Returns undefined when missing.
function strField(input: unknown, field: string): string | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const value = (input as Record<string, unknown>)[field];
  return typeof value === "string" ? value : undefined;
}

// "/a/b/components/Sidebar.tsx" -> "components/Sidebar.tsx". Keeps the parent folder and file name.
function shortPath(path: string): string {
  const parts = path.split("/");
  return parts.slice(-2).join("/");
}

// The command a shell call ran, without the wrapper Codex adds and without a
// leading `cd <dir> &&`. "/bin/zsh -lc 'bun test'" -> "bun test".
export function shellCommand(input: unknown): string {
  let command = (strField(input, "command") ?? "").trim();
  const wrapped = command.match(/^\S*\/?(?:zsh|bash|sh)\s+-l?c\s+(['"])([\s\S]*)\1$/);
  if (wrapped) command = wrapped[2]!;
  return command.replace(/^cd\s+\S+\s*&&\s*/, "").trim();
}

// One file change in a Codex apply_patch call.
type Change = { path: string; diff?: string };

// Codex sends apply_patch input as the list of changes itself.
function patchChanges(input: unknown): Change[] {
  return Array.isArray(input) ? (input as Change[]) : [];
}

const isShell = (name: string) => name === "Bash" || name === "shell";

// The verb shown for a tool call, so a row reads "Ran bun test".
function label(name: string): string {
  if (isShell(name)) return "Ran";
  if (name === "apply_patch" || name === "Edit" || name === "MultiEdit") return "Edited";
  if (name === "Write") return "Wrote";
  if (name === "Glob" || name === "Grep") return "Searched";
  if (name === "WebFetch") return "Fetched";
  if (name === "WebSearch") return "Searched web";
  if (name === "TodoWrite") return "Todos";
  if (name === "update_plan") return "Plan";
  if (name.startsWith("mcp__hive__")) return "Hive";
  return name;
}

// One line about what the tool call does, shown after the verb.
function summarize(name: string, input: unknown): string {
  if (isShell(name)) return shellCommand(input);
  if (name === "apply_patch") return patchChanges(input).map((c) => shortPath(c.path)).join(", ");
  if (name === "Read" || name === "Write" || name === "Edit" || name === "MultiEdit") {
    const path = strField(input, "file_path");
    return path ? shortPath(path) : "";
  }
  if (name === "Glob" || name === "Grep") return strField(input, "pattern") ?? "";
  if (name === "WebFetch") return strField(input, "url") ?? "";
  if (name === "WebSearch") return strField(input, "query") ?? "";
  if (name === "TodoWrite") return "updated the list";
  if (name === "update_plan") return "updated the plan";
  if (name.startsWith("mcp__hive__")) {
    // Hive's own tools: the action, plus the project or bee it's about.
    const action = name.slice("mcp__hive__".length);
    const target =
      strField(input, "project_path")?.split("/").pop() ?? strField(input, "bee_id")?.slice(0, 8);
    return target ? `${action} · ${target}` : action;
  }
  return JSON.stringify(input)?.slice(0, 80) ?? "";
}

// A small icon per tool kind, so the transcript is easy to scan.
function toolIcon(name: string) {
  if (isShell(name)) return Terminal;
  if (["apply_patch", "Read", "Write", "Edit", "MultiEdit"].includes(name)) return FileText;
  if (name === "Glob" || name === "Grep") return Search;
  if (name === "WebFetch" || name === "WebSearch") return Globe;
  if (name === "TodoWrite" || name === "update_plan") return ListTodo;
  if (name.startsWith("mcp__hive__")) return Hexagon;
  return Wrench;
}

const PRE = "max-h-[320px] overflow-auto rounded-md bg-muted/70 p-2.5 font-mono text-[0.6875rem] leading-relaxed whitespace-pre-wrap break-words";

// What an open tool call shows. Shell calls look like a terminal, edits show
// their diff, and everything else falls back to the raw input and output.
function Details({ block, running }: { block: ToolBlock; running: boolean }) {
  const output = running ? "Running..." : block.output || "(no output)";

  if (isShell(block.name))
    return (
      <TerminalBlock command={shellCommand(block.input)} output={block.output} cwd={strField(block.input, "cwd")} status={block.isError ? "error" : running ? "running" : "complete"} />
    );

  const changes = toolChanges(block.name, block.input);
  if (changes.length > 0)
    return (
      <div className="space-y-2">
        {changes.map((c, i) => <CodeDiff key={`${c.path}:${i}`} path={c.path} text={c.diff} />)}
        {block.isError && <p role="alert" className="text-destructive">{output}</p>}
      </div>
    );

  return (
    <div className="space-y-2">
      <pre className={PRE}>{JSON.stringify(block.input, null, 2) ?? String(block.input)}</pre>
      <pre className={cn(PRE, block.isError && "text-destructive")}>{output}</pre>
    </div>
  );
}

// A tool call in the transcript. Collapsed: one flat row like "Ran bun test".
// Open: a terminal view, a diff, or the raw input and output. Spinner while
// running, red when the call failed.
export function ToolCard({ block, compact = false }: { block: ToolBlock; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const Icon = toolIcon(block.name);
  const summary = summarize(block.name, block.input);
  const running = block.output === undefined;

  return (
    <ToolCall label={label(block.name)} activeLabel={isShell(block.name) ? "Running" : block.name} query={summary} running={running} failed={block.isError} open={open} onOpenChange={setOpen}
      icon={compact && isShell(block.name) ? undefined : <Icon aria-hidden="true" className="size-3.5 shrink-0" />}>
      <Details block={block} running={running} />
    </ToolCall>
  );
}

// What a tool call did, for the group summary line.
type ToolKind = "read" | "search" | "edit" | "command" | "other";

const READ_COMMANDS = new Set(["cat", "head", "tail", "wc", "less", "nl"]);
const SEARCH_COMMANDS = new Set(["grep", "rg", "find", "fd", "ls", "tree"]);

// Sorts a call into a kind. Shell commands count by their first word, so
// `sed -n` and `grep` read like Read and Grep.
function toolKind(block: ToolBlock): ToolKind {
  const name = block.name;
  if (name === "Read") return "read";
  if (name === "Grep" || name === "Glob") return "search";
  if (["Edit", "Write", "MultiEdit", "NotebookEdit", "apply_patch"].includes(name)) return "edit";
  if (!isShell(name)) return "other";
  const command = shellCommand(block.input);
  const first = command.split(/\s+/)[0] ?? "";
  if (READ_COMMANDS.has(first) || (first === "sed" && /^sed\s+-n\b/.test(command))) return "read";
  if (SEARCH_COMMANDS.has(first)) return "search";
  return "command";
}

// "Read 3 files, 2 searches, ran 1 command". Counts calls, not distinct files.
export function groupSummary(blocks: ToolBlock[]): string {
  const count = (kind: ToolKind) => blocks.filter((b) => toolKind(b) === kind).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    count("read") && `read ${plural(count("read"), "file", "files")}`,
    count("search") && plural(count("search"), "search", "searches"),
    count("edit") && `edited ${plural(count("edit"), "file", "files")}`,
    count("command") && `ran ${plural(count("command"), "command", "commands")}`,
    count("other") && `used ${plural(count("other"), "tool", "tools")}`,
  ].filter(Boolean) as string[];
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Completed tool runs fold into one summary; raw details remain in each ToolCard.
export function ToolGroup({ blocks, compact = false }: { blocks: ToolBlock[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const running = blocks.find((b) => b.output === undefined);
  const failed = blocks.filter((b) => b.isError).length;

  return (
    <div className="text-xs">
      <button
        className="group flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-muted-foreground outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
      >
        {running ? (
          <LoaderCircle className="size-3.5 shrink-0 motion-safe:animate-spin" />
        ) : (
          <Wrench className="size-3.5 shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {running
            ? `${label(running.name)} ${summarize(running.name, running.input)}`
            : groupSummary(blocks)}
        </span>
        {failed > 0 && <span className="shrink-0 text-destructive">{failed} failed</span>}
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && (
        <div id={contentId} className="mt-1 space-y-1 pl-3">
          {blocks.map((b) => (
            <div key={b.id} className="min-w-0">
              <ToolCard block={b} compact={compact} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
