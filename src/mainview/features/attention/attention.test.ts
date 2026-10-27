import { describe, expect, test } from "bun:test";
import type { Bee, PermissionRequest } from "@shared/bee";
import { attentionItems, projectStatusBee } from "./attention";

const request: PermissionRequest = { id: "r", toolName: "Bash", title: "Claude wants to run ls", input: {}, canAlwaysAllow: true };
function bee(id: string, extra: Partial<Bee> = {}): Bee {
  return { id, permissionRequests: [], busy: false, archived: false, updatedAt: 1, ...extra } as Bee;
}

describe("attentionItems", () => {
  test("puts blockers before finished work, newest first", () => {
    const items = attentionItems([
      bee("done-old", { lastTurn: { outcome: "done", at: 10 } }),
      bee("done-new", { lastTurn: { outcome: "done", at: 30 } }),
      bee("failed", { lastTurn: { outcome: "failed", at: 5 } }),
      bee("asks", { permissionRequests: [request], updatedAt: 1 }),
    ]);
    expect(items.map((i) => [i.bee.id, i.kind])).toEqual([
      ["asks", "needs-you"], ["failed", "failed"], ["done-new", "done"], ["done-old", "done"],
    ]);
  });

  test("leaves out seen turns, archived sessions, and finishes of busy sessions", () => {
    expect(attentionItems([
      bee("seen", { lastTurn: { outcome: "failed", at: 10 }, seenAt: 20 }),
      bee("archived", { archived: true, permissionRequests: [request] }),
      bee("working-again", { busy: true, lastTurn: { outcome: "done", at: 10 } }),
    ])).toEqual([]);
  });
});

test("a collapsed project shows the approval, not a busy session listed first", () => {
  expect(projectStatusBee([bee("busy", { busy: true }), bee("asks", { permissionRequests: [request] })])?.id).toBe("asks");
});
