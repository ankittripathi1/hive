import { useState } from "react";
import { ChevronRight, FileText, Globe, Hexagon, ListTodo, LoaderCircle, Search, Terminal, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Block } from "../../shared/bee";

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

// One line about what the tool call does, shown next to the tool name.
function summarize(name: string, input: unknown): string {
  // "shell" and "apply_patch" are Codex's names for running commands and editing files.
  if (name === "Bash" || name === "shell") return strField(input, "command") ?? "";
  if (name === "apply_patch") {
    const changes = (input as { changes?: { path: string }[] })?.changes ?? [];
    return changes.map((c) => shortPath(c.path)).join(", ") || "Edit files";
  }
  if (name === "Read" || name === "Write" || name === "Edit" || name === "MultiEdit") {
    const path = strField(input, "file_path");
    return path ? shortPath(path) : "";
  }
  if (name === "Glob" || name === "Grep") return strField(input, "pattern") ?? "";
  if (name === "WebFetch") return strField(input, "url") ?? "";
  if (name === "WebSearch") return strField(input, "query") ?? "";
  if (name === "TodoWrite") return "Updated todo list";
  if (name.startsWith("mcp__hive__")) {
    // Hive's own tools: the action, plus the project or bee it's about.
    const action = name.slice("mcp__hive__".length);
    const target = strField(input, "project_path")?.split("/").pop() ?? strField(input, "bee_id")?.slice(0, 8);
    return target ? `${action} · ${target}` : action;
  }
  return JSON.stringify(input)?.slice(0, 80) ?? "";
}

// A small icon per tool kind, so the transcript is easy to scan.
function toolIcon(name: string) {
  if (name === "Bash" || name === "shell") return Terminal;
  if (name === "apply_patch") return FileText;
  if (name === "Read" || name === "Write" || name === "Edit" || name === "MultiEdit") return FileText;
  if (name === "Glob" || name === "Grep") return Search;
  if (name === "WebFetch" || name === "WebSearch") return Globe;
  if (name === "TodoWrite") return ListTodo;
  if (name.startsWith("mcp__hive__")) return Hexagon;
  return Wrench;
}

// A tool call in the transcript. Collapsed: one line with icon, name and a
// short summary. Expanded: the full input and output. Spinner while running,
// red when the call failed.
export function ToolCard({ block }: { block: ToolBlock }) {
  const [open, setOpen] = useState(false);
  const Icon = toolIcon(block.name);
  const summary = summarize(block.name, block.input);
  const running = block.output === undefined;

  return (
    <div className={cn("rounded-md border text-xs", block.isError && "border-destructive/50")}>
      <button
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
        onClick={() => setOpen(!open)}
      >
        {running ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Icon className={cn("size-3.5 shrink-0", block.isError && "text-destructive")} />
        )}
        <span className="shrink-0 font-medium">{block.name.startsWith("mcp__hive__") ? "Hive" : block.name}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground" title={summary}>
          {summary}
        </span>
        <ChevronRight
          className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
        />
      </button>
      {open && (
        <div className="space-y-2 border-t px-2 py-2">
          <div>
            <div className="mb-1 font-medium text-muted-foreground">Input</div>
            <pre className="max-h-[300px] overflow-auto rounded-md bg-muted p-2 font-mono whitespace-pre-wrap break-words">
              {JSON.stringify(block.input, null, 2) ?? String(block.input)}
            </pre>
          </div>
          <div>
            <div className="mb-1 font-medium text-muted-foreground">Output</div>
            {running ? (
              <div className="text-muted-foreground italic">Running...</div>
            ) : (
              <pre
                className={cn(
                  "max-h-[300px] overflow-auto rounded-md bg-muted p-2 font-mono whitespace-pre-wrap break-words",
                  block.isError && "text-destructive",
                )}
              >
                {block.output}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// What a tool call did, for the group summary line.
type ToolKind = "read" | "search" | "edit" | "command" | "other";

const READ_COMMANDS = new Set(["cat", "head", "tail", "wc", "less", "nl"]);
const SEARCH_COMMANDS = new Set(["grep", "rg", "find", "fd", "ls", "tree"]);

// Sorts a call into a kind. Shell commands count by their first word, after a
// leading `cd <dir> &&`, so `sed -n` and `grep` read like Read and Grep.
function toolKind(block: ToolBlock): ToolKind {
  const name = block.name;
  if (name === "Read") return "read";
  if (name === "Grep" || name === "Glob") return "search";
  if (["Edit", "Write", "MultiEdit", "NotebookEdit", "apply_patch"].includes(name)) return "edit";
  if (name !== "Bash" && name !== "shell") return "other";
  const command = (strField(block.input, "command") ?? "").replace(/^\s*cd\s+\S+\s*&&\s*/, "").trim();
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

// Several tool calls in a row, folded into one line like Claude Code's
// terminal does: "Read 3 files, 2 searches". While a call runs, the line
// shows that call instead. Opening it lists every call as a ToolCard.
export function ToolGroup({ blocks }: { blocks: ToolBlock[] }) {
  const [open, setOpen] = useState(false);
  const running = blocks.find((b) => b.output === undefined);
  const failed = blocks.filter((b) => b.isError).length;

  return (
    <div className="text-xs">
      <button
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted-foreground hover:bg-muted"
        onClick={() => setOpen(!open)}
      >
        {running ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        ) : (
          <Wrench className="size-3.5 shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {running ? `${running.name} ${summarize(running.name, running.input)}` : groupSummary(blocks)}
        </span>
        {failed > 0 && <span className="shrink-0 text-destructive">{failed} failed</span>}
        <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="mt-1 ml-3.5 space-y-1 border-l pl-3">
          {blocks.map((b) => (
            <ToolCard key={b.id} block={b} />
          ))}
        </div>
      )}
    </div>
  );
}
