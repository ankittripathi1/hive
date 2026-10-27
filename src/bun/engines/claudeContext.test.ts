import { expect, test } from "bun:test";
import { claudeContext } from "./claudeContext";

test("Claude context keeps category kinds and per-file/tool details", () => {
  const context = claudeContext({
    totalTokens: 1000, rawMaxTokens: 200000,
    categories: [
      { name: "Messages", tokens: 700, kind: "used", color: "blue" },
      { name: "Memory files", tokens: 300, kind: "used", color: "green" },
      { name: "Deferred tools", tokens: 5000, kind: "deferred", color: "gray" },
      { name: "Compaction buffer", tokens: 10000, kind: "buffer", color: "gray" },
    ],
    memoryFiles: [{ path: "/project/CLAUDE.md", type: "Project", tokens: 300 }],
    mcpTools: [{ name: "mcp__search", serverName: "search", tokens: 150 }],
  });
  expect(context.used).toBe(1000);
  expect(context.estimated).toBe(true);
  expect(context.categories?.map((part) => part.kind)).toEqual(["used", "used", "deferred", "buffer"]);
  expect(context.details).toEqual([
    { name: "Memory / instruction files", items: [{ name: "/project/CLAUDE.md", tokens: 300 }] },
    { name: "MCP tools", items: [{ name: "mcp__search", tokens: 150 }] },
  ]);
});

test("older Claude responses without breakdown data still produce a total", () => {
  const context = claudeContext({ totalTokens: 1200, rawMaxTokens: 200000 });
  expect(context.used).toBe(1200);
  expect(context.categories).toBeUndefined();
  expect(context.details).toBeUndefined();
});
