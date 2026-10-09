import type { Bee, Block } from "../shared/bee";

// How much of the old chat goes into a handoff brief. Small on purpose: the
// new agent gets the gist, not the whole history, so it starts fast and cheap.
const USER_MESSAGES = 3;
const USER_CHARS = 300;
const ANSWER_CHARS = 1200;
const MAX_FILES = 20;
const FILE_CHARS = 1800;

// Writes a short summary of a bee's chat for the agent that takes it over
// after a provider switch (Claude to Codex, or back). The new agent can't
// see the old session, so this goes in front of the user's next message.
export function handoffBrief(bee: Bee, fromProvider: string): string {
  const blocks = bee.blocks.slice(bee.contextStart ?? 0);
  const requests = blocks
    .filter((b): b is Extract<Block, { kind: "user" }> => b.kind === "user")
    .slice(-USER_MESSAGES)
    .map((b) => `- ${cut(b.text, USER_CHARS)}`);
  const answer = blocks.findLast((b) => b.kind === "text");
  const files = touchedFiles(blocks);
  const original = blocks.find((b) => b.kind === "user");

  const parts = [
    `[Hive handoff] You are taking over this session from ${fromProvider}. You can't see the earlier chat, so here is a short summary.`,
    `Working folder: ${cut(bee.worktree?.path ?? bee.cwd, 512)}${bee.worktree ? ` (branch ${cut(bee.worktree.branch, 128)})` : ""}`,
  ];
  if (original?.kind === "user") parts.push(`Original goal:\n${cut(original.text, 400)}`);
  if (requests.length) parts.push(`The user's recent requests:\n${requests.join("\n")}`);
  if (answer?.kind === "text")
    parts.push(`The previous agent's last answer:\n${cut(answer.text, ANSWER_CHARS)}`);
  if (files.length)
    parts.push(`Files it read or changed:\n${files.map((f) => `- ${f}`).join("\n")}`);
  parts.push("Continue from here. The user's new message follows.");
  return parts.join("\n\n");
}

// File paths named in tool calls (Claude's file_path, Codex's changes), newest
// first and without repeats.
function touchedFiles(blocks: Block[]): string[] {
  const files: string[] = [];
  for (const b of [...blocks].reverse()) {
    if (b.kind !== "tool") continue;
    if (typeof b.input !== "object" || b.input === null) continue;
    const input = b.input as Record<string, unknown>;
    const changes = Array.isArray(input.changes) ? input.changes : [];
    const paths = [
      input.file_path,
      ...changes.map((c: unknown) =>
        typeof c === "object" && c !== null && "path" in c ? c.path : undefined,
      ),
    ];
    for (const p of paths) {
      if (typeof p === "string" && !files.includes(p)) files.push(p);
    }
  }
  let remaining = FILE_CHARS;
  return files.slice(0, MAX_FILES).filter((path) => {
    if (path.length + 3 > remaining) return false;
    remaining -= path.length + 3;
    return true;
  });
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}
