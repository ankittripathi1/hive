import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Bee, Block } from "../shared/bee";

// Writes a bee's transcript as a Markdown file in ~/Downloads and returns
// its path. An existing file with the same name is kept; the new one gets
// a number, like "Fix login (2).md".
export async function exportTranscript(bee: Bee, agentName: string): Promise<string> {
  const path = freePath(join(homedir(), "Downloads"), fileName(bee.title));
  await Bun.write(path, transcriptMarkdown(bee, agentName));
  return path;
}

// The transcript as Markdown: a header with where and how it ran, then each
// message under a heading. Tool calls are one line each, without their output.
export function transcriptMarkdown(bee: Bee, agentName: string): string {
  const date = new Date(bee.createdAt).toLocaleString();
  const lines = [
    `# ${bee.title}`,
    "",
    `- Project: ${bee.cwd}${bee.worktree ? ` (branch ${bee.worktree.branch})` : ""}`,
    `- Agent: ${agentName}, ${bee.model}`,
    `- Started: ${date}`,
    "",
  ];
  let last: Block["kind"] | null = null;
  for (const b of bee.blocks) {
    // A new heading only when the speaker changes, so a run of tool calls
    // and text from the agent stays under one heading.
    const speaker = b.kind === "tool" ? "text" : b.kind;
    if (speaker !== last && b.kind !== "note") {
      lines.push(`## ${speaker === "user" ? "You" : speaker === "report" ? "Hive" : agentName}`, "");
      last = speaker;
    }
    if (b.kind === "user") {
      lines.push(b.text, "");
      for (const img of b.images ?? []) lines.push(`![${img.name}](${img.path})`, "");
    }
    if (b.kind === "text" || b.kind === "report") lines.push(b.text, "");
    if (b.kind === "tool") lines.push(`- **${b.name}** ${toolLine(b.input)}${b.isError ? " (failed)" : ""}`, "");
    if (b.kind === "note") lines.push(`_${b.text}_`, "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

// The most telling field of a tool's input, in backticks, like the command or file.
function toolLine(input: unknown): string {
  const fields = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  for (const key of ["command", "file_path", "pattern", "url", "query", "path"]) {
    const value = fields[key];
    if (typeof value === "string") return `\`${value.split("\n")[0]}\``;
  }
  return "";
}

// A safe file name from a title: no slashes or colons, at most 80 characters.
function fileName(title: string): string {
  const clean = title.replace(/[/\\:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);
  return clean || "Transcript";
}

// "<dir>/<name>.md", or "<name> (2).md" and so on when that file exists.
function freePath(dir: string, name: string): string {
  let path = join(dir, `${name}.md`);
  for (let n = 2; existsSync(path); n++) path = join(dir, `${name} (${n}).md`);
  return path;
}
