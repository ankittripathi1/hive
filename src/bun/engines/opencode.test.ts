import { expect, test } from "bun:test";
import type { Part } from "@opencode-ai/sdk/v2";
import { modelRef, partEvents, permissionRules, pickOpencode } from "./opencode";

test("the first OpenCode 1.x on the PATH wins over 2.x", () => {
  const v2 = { path: "/home/.opencode/bin/opencode", version: "2.2.1" };
  const v1 = { path: "/opt/homebrew/bin/opencode", version: "1.18.31" };
  expect(pickOpencode([v2, { path: "/broken/opencode" }, v1])).toBe(v1.path);
  expect(pickOpencode([v2])).toBeUndefined();
});

// OpenCode applies the last matching rule.
function action(access: Parameters<typeof permissionRules>[0], permission: string, pattern = "src/a.ts") {
  const glob = (p: string) => new RegExp(`^${p.replace(/\./g, "\\.").replace(/\*/g, ".*")}$`);
  return permissionRules(access).findLast((r) => glob(r.permission).test(permission) && glob(r.pattern).test(pattern))?.action;
}

test("access levels map to OpenCode permission rules", () => {
  expect(action("ask", "read")).toBe("allow");
  expect(action("ask", "edit")).toBe("ask");
  expect(action("ask", "bash")).toBe("ask");
  expect(action("edits", "edit")).toBe("allow");
  expect(action("edits", "bash")).toBe("ask");
  expect(action("auto", "edit")).toBe("allow");
  expect(action("edits", "read", ".env")).toBe("ask");
  expect(action("edits", "read", ".env.example")).toBe("allow");
  expect(action("all", "bash")).toBe("allow");
  expect(action("all", "question")).toBe("deny");
});

test("model ids split at the first slash", () => {
  expect(modelRef("opencode-go/kimi-k2")).toEqual({ providerID: "opencode-go", modelID: "kimi-k2" });
  expect(modelRef("openrouter/qwen/qwen3-coder")).toEqual({ providerID: "openrouter", modelID: "qwen/qwen3-coder" });
});

test("tool and text parts become Hive events once", () => {
  const seen = new Set<string>();
  const tool = (state: object) => ({ id: "p1", sessionID: "s", messageID: "m", type: "tool", callID: "c1", tool: "edit", state }) as Part;
  const input = { filePath: "/x/a.ts", oldString: "a", newString: "b" };
  expect(partEvents(tool({ status: "pending", input: {}, raw: "" }), seen)).toEqual([]);
  expect(partEvents(tool({ status: "running", input, time: { start: 1 } }), seen)).toEqual([
    { type: "tool_call", id: "c1", name: "Edit", input: { file_path: "/x/a.ts", old_string: "a", new_string: "b" } },
  ]);
  expect(partEvents(tool({ status: "completed", input, output: "ok", title: "", metadata: {}, time: { start: 1, end: 2 } }), seen)).toEqual([
    { type: "tool_result", id: "c1", output: "ok", isError: false },
  ]);

  const text = (end?: number) => ({ id: "t1", sessionID: "s", messageID: "m", type: "text", text: "done", time: { start: 1, end } }) as Part;
  expect(partEvents(text(), seen)).toEqual([]);
  expect(partEvents(text(2), seen)).toEqual([{ type: "text", text: "done" }]);
  expect(partEvents(text(2), seen)).toEqual([]);
});
