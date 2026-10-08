import { useState } from "react";
import { ChevronRight, FileText, Globe, Hexagon, ListTodo, LoaderCircle, Search, Terminal, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Block } from "../../shared/bee";

// The "tool" variant of a transcript block.
type ToolBlock = Extract<Block, { kind: "tool" }>;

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
