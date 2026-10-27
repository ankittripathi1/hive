import type { SDKControlGetContextUsageResponse } from "@anthropic-ai/claude-agent-sdk";
import type { ContextUsage } from "../../shared/bee";

type Reading = Pick<SDKControlGetContextUsageResponse, "totalTokens" | "rawMaxTokens"> & Partial<SDKControlGetContextUsageResponse>;

// Summary readings include local estimates. Keep provider classifications so
// deferred schemas and compaction reserves never count as used content.
export function claudeContext(info: Reading): ContextUsage {
  const details = [
    { name: "Memory / instruction files", items: info.memoryFiles?.map((file) => ({ name: file.path, tokens: file.tokens })) ?? [] },
    { name: "MCP tools", items: info.mcpTools?.map((tool) => ({ name: tool.name, tokens: tool.tokens })) ?? [] },
    { name: "System tools", items: info.systemTools ?? [] },
    { name: "System prompt sections", items: info.systemPromptSections ?? [] },
    { name: "Agent definitions", items: info.agents?.map((agent) => ({ name: agent.agentType, tokens: agent.tokens })) ?? [] },
    { name: "Skill descriptions", items: info.skills?.skillFrontmatter ?? [] },
  ].map((group) => ({ ...group, items: group.items.filter((item) => Number.isFinite(item.tokens) && item.tokens > 0).map(({ name, tokens }) => ({ name, tokens })) }))
    .filter((group) => group.items.length > 0);
  const categories = info.categories?.filter((part) => Number.isFinite(part.tokens) && part.tokens >= 0 && (["used", "free", "buffer", "deferred"].includes(part.kind) || part.isDeferred))
    .map(({ name, tokens, kind }) => ({ name, tokens, kind: kind ?? "deferred" as const }));
  return {
    used: info.totalTokens,
    window: info.rawMaxTokens,
    estimated: true,
    measuredAt: Date.now(),
    ...(categories?.length ? { categories } : {}),
    ...(details.length ? { details } : {}),
  };
}
