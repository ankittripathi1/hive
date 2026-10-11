import type { ProviderId, SlashCommand } from "./bee";
import type { CatalogSkill } from "./skills";

// Commands handled by Hive never become model prompts. Provider discovery adds
// native SDK commands and skills to this list, without duplicate built-ins.
export function sessionCommands(provider: ProviderId): SlashCommand[] {
  const commands: SlashCommand[] = [
    { name: "clear", description: "Start fresh context and hide earlier messages; keep saved history", argumentHint: "[new title]" },
    { name: "new", description: "Start fresh context while keeping earlier messages visible", argumentHint: "[new title]" },
    { name: "compact", description: "Compact native context; keep the transcript", argumentHint: provider !== "codex" ? "[what to preserve]" : undefined },
    { name: "model", description: "Choose the session model and reasoning effort", argumentHint: "[model id]" },
    { name: "reasoning", description: "Choose reasoning effort", aliases: ["effort"], argumentHint: "[level]" },
    { name: "permissions", description: "Choose what the agent can do without asking", aliases: ["approvals"], argumentHint: "[ask | edits | auto | all]" },
    { name: "status", description: "Show model, permissions, context and token usage" },
    { name: "rename", description: "Rename this conversation", argumentHint: "<title>" },
    { name: "diff", description: "Show the Changes tab" },
    { name: "skills", description: "Open the Skills settings" },
    { name: "copy", description: "Copy the latest completed answer" },
    { name: "fork", description: "Fork the native provider session into a new conversation" },
    { name: "resume", description: "Resume a conversation saved in Hive", argumentHint: "[Hive session id]" },
    { name: "usage", description: "Show current subscription usage" },
    { name: "archive", description: "Archive this Hive conversation and close its tab" },
    { name: "exit", description: "Close this chat tab; keep its saved conversation", aliases: ["quit"] },
    { name: "help", description: "List commands available in this session" },
  ];
  if (provider === "codex") commands.push(
    { name: "goal", description: "View, set, pause, resume, edit or clear a native Codex goal", argumentHint: "[objective | pause | resume | clear | edit objective]" },
    { name: "review", description: "Run Codex's native code reviewer", argumentHint: "[--base branch | --commit sha | instructions]" },
    { name: "init", description: "Ask Codex to create project instructions in AGENTS.md" },
    { name: "mcp", description: "Show Hive's MCP policy" },
    { name: "hooks", description: "Show Hive's hooks policy" },
  );
  return commands;
}

export function mergeCommands(provider: ProviderId, native: SlashCommand[]): SlashCommand[] {
  const builtins = sessionCommands(provider);
  const names = new Set(builtins.flatMap((c) => [c.name, ...(c.aliases ?? [])]));
  return [...builtins, ...native.filter((c) => !names.has(c.name))];
}

// Makes a provider's command list match the Skills page: Off skills are
// dropped, and Manual skills are tagged, or added when the provider hides them.
export function applySkillStates(native: SlashCommand[], skills: CatalogSkill[]): SlashCommand[] {
  const byName = new Map(skills.map((s) => [s.name, s]));
  const listed = native.filter((c) => byName.get(c.name)?.state !== "off");
  const names = new Set(listed.map((c) => c.name));
  const missing = skills
    .filter((s) => s.state === "manual" && !names.has(s.name))
    .map((s): SlashCommand => ({ name: s.name, description: s.description, kind: "skill" }));
  return [...listed, ...missing].map((c) => (byName.get(c.name)?.state === "manual" ? { ...c, manual: true } : c));
}

export type CommandResult =
  | { action: "model" | "permissions" | "diff" | "skills" | "resume" | "close" }
  | { action: "open"; beeId: string }
  | { action: "copy"; text: string };

// These need terminal UI, account-wide configuration, or an integration Hive
// doesn't expose. Give a specific error rather than sending them to the agent.
export const codexCommandLimits: Record<string, string> = {
  plan: "The installed Codex app-server does not expose plan-mode switching to Hive.",
  fast: "Service-tier controls are not exposed by Hive's model catalog yet.",
  personality: "The installed Codex protocol deprecates personality switching.",
  approve: "Retry denied actions through the approval prompt; Hive does not expose native denial retry yet.",
  agent: "Native subagent thread switching is not exposed in Hive yet. Queen workers are separate Hive sessions.",
  subagents: "Native subagent thread switching is not exposed in Hive yet.",
  ps: "Native background terminal inspection is not exposed in Hive yet.",
  stop: "Native background terminal shutdown is not exposed in Hive yet. Use Stop to interrupt the active turn.",
  side: "Ephemeral native side chats are not exposed in Hive yet. Use /fork for a separate conversation.",
  btw: "Ephemeral native side chats are not exposed in Hive yet. Use /fork for a separate conversation.",
  apps: "External connectors are disabled by Hive's current context policy.",
  plugins: "Plugin management is not exposed in Hive. Use the Codex CLI to manage plugins.",
  memories: "Account-wide memory configuration is not exposed in Hive.",
  logout: "Use codex logout in a terminal to sign out; this affects all Codex sessions.",
  feedback: "Use the Codex CLI to submit diagnostic feedback.",
  import: "Use the Codex CLI to import external configuration and conversations.",
  experimental: "Use the Codex CLI to configure experimental features.",
  "debug-config": "Use the Codex CLI to inspect native config layers.",
  mention: "Include the file path in your message, or browse it in Hive's files pane.",
  delete: "Use Hive's session menu to delete with its existing confirmation.",
};
for (const name of ["ide", "keymap", "vim", "raw", "statusline", "title", "theme", "pets", "pet", "app", "setup-default-sandbox", "sandbox-add-read-dir"])
  codexCommandLimits[name] = `/${name} controls the native terminal or another Codex surface, rather than a Hive session.`;
