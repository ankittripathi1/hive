import { expect, test } from "bun:test";
import { emptyUsage, type Bee } from "../shared/bee";
import { noticeFor } from "./notices";

const bee: Bee = {
  id: "b1", role: "worker", startedBy: "user", title: "Fix login", cwd: "/Users/me/Developer/hive",
  provider: "claude", model: "opus", access: "ask", blocks: [], busy: false, usage: emptyUsage, costUsd: 0,
  permissionRequests: [{ id: "r1", toolName: "Bash", title: "Claude wants to run bun test", input: {}, canAlwaysAllow: true }],
  archived: false, createdAt: 0, updatedAt: 0,
};

test("names the bee, its project and what happened", () => {
  const away = { focused: false, beeId: "b1" };
  expect(noticeFor(bee, "turn_done", away)).toEqual({ title: "Fix login", subtitle: "hive", body: "Finished" });
  expect(noticeFor(bee, "permission", away)?.body).toBe("Needs your answer: Claude wants to run bun test");
  expect(noticeFor(bee, "failed", away)?.body).toStartWith("Failed");
});

test("skips only the session on screen in a focused window", () => {
  expect(noticeFor(bee, "turn_done", { focused: true, beeId: "b1" })).toBeUndefined();
  expect(noticeFor(bee, "turn_done", { focused: true, beeId: "other" })).toBeDefined();
  expect(noticeFor(bee, "turn_done", { focused: false, beeId: "b1" })).toBeDefined();
});
