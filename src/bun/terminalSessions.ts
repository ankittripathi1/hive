import { getSessionMessages, listSessions, type SessionMessage } from "@anthropic-ai/claude-agent-sdk";
import type { Block, TerminalSession } from "../shared/bee";

// Lists the Claude Code sessions that ran in this exact folder, newest first.
// It only reads the SDK's session list, not the session files themselves,
// so it stays fast even with many long sessions.
export async function listTerminalSessions(projectPath: string): Promise<TerminalSession[]> {
  const sessions = await listSessions({ dir: projectPath, includeWorktrees: false });
  return sessions
    .filter((s) => s.cwd === projectPath && s.firstPrompt && !COMMAND_WRAPPER.test(s.firstPrompt))
    .map((s) => {
      // The SDK also uses the first prompt as its summary when there is no title.
      const summary = s.summary === s.firstPrompt ? undefined : s.summary;
      return {
        sessionId: s.sessionId,
        title: s.customTitle || summary || (s.firstPrompt ?? "").slice(0, 60),
        updatedAt: s.lastModified,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

// Reads a project's session into Hive blocks without starting or changing it.
export async function readTerminalSession(projectPath: string, sessionId: string): Promise<Block[]> {
  const sessions = await listSessions({ dir: projectPath, includeWorktrees: false });
  if (!sessions.some((session) => session.sessionId === sessionId && session.cwd === projectPath)) return [];
  const messages = await getSessionMessages(sessionId, { dir: projectPath });
  const blocks: Block[] = [];
  for (const message of messages) {
    if (!isConversationMessage(message)) continue;
    if (message.type === "user") {
      const text = userText(message);
      if (text) blocks.push({ kind: "user", text });
    }
    const content = record(message.message)?.content;
    if (!Array.isArray(content)) {
      if (message.type === "assistant" && typeof content === "string" && content.trim()) {
        blocks.push({ kind: "text", text: content });
      }
      continue;
    }
    for (const item of content) {
      const part = record(item);
      if (!part) continue;
      if (message.type === "assistant" && part.type === "text" && typeof part.text === "string") {
        blocks.push({ kind: "text", text: part.text });
      } else if (message.type === "assistant" && part.type === "tool_use" &&
        typeof part.id === "string" && typeof part.name === "string") {
        blocks.push({ kind: "tool", id: part.id, name: part.name, input: part.input });
      } else if (message.type === "user" && part.type === "tool_result") {
        // Tool results are user messages. Fill every matching call, as applyEvent does.
        for (const block of blocks) {
          if (block.kind !== "tool" || block.id !== part.tool_use_id) continue;
          block.output = typeof part.content === "string" ? part.content : JSON.stringify(part.content ?? "");
          block.isError = Boolean(part.is_error);
        }
      }
    }
  }
  return blocks;
}

// Text Claude Code records for slash commands like /model. Not a real message.
const COMMAND_WRAPPER = /<(?:command-name|local-command-stdout|local-command-caveat)(?:\s|>)/;

// Narrows the SDK's unknown message payloads before reading their fields.
function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

// Keeps main conversation messages. The SDK filters sidechains before returning them.
function isConversationMessage(message: SessionMessage): boolean {
  // The installed SDK returns is_meta, but does not declare it in SessionMessage.
  return (message.type === "user" || message.type === "assistant") &&
    !record(message)?.is_meta && !message.parent_tool_use_id && !message.parent_agent_id;
}

// Gets user text for the transcript and title, leaving out local command output.
function userText(message: SessionMessage): string {
  const content = record(message.message)?.content;
  const text = typeof content === "string" ? content : Array.isArray(content)
    ? content.flatMap((item): string[] => {
      const part = record(item);
      return part?.type === "text" && typeof part.text === "string" ? [part.text] : [];
    }).join("\n")
    : "";
  if (COMMAND_WRAPPER.test(text)) return "";
  return text.trim() ? text : "";
}
