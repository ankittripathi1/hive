import { describe, expect, test } from "bun:test";
import type { Bee } from "../shared/bee";
import { shouldAutoSettle } from "./autoSettle";

const HOUR = 60 * 60 * 1000;
const now = 1_000 * HOUR;

// A worker that has been idle for `idleHours`.
function bee(idleHours: number, extra: Partial<Bee> = {}): Bee {
  return {
    id: "b",
    role: "worker",
    startedBy: "user",
    title: "t",
    cwd: "/p",
    provider: "claude",
    model: "opus",
    access: "edits",
    blocks: [],
    busy: false,
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    costUsd: 0,
    permissionRequests: [],
    archived: false,
    createdAt: 0,
    updatedAt: now - idleHours * HOUR,
    ...extra,
  };
}

describe("shouldAutoSettle", () => {
  test("settles a worker once it has been idle long enough", () => {
    expect(shouldAutoSettle(bee(71), now, 72)).toBe(false);
    expect(shouldAutoSettle(bee(72), now, 72)).toBe(true);
  });

  test("never settles when the setting is off", () => {
    expect(shouldAutoSettle(bee(1000), now, null)).toBe(false);
  });

  test("keeps sessions that are pinned, unsettled by hand, or already put away", () => {
    for (const extra of [
      { pinned: true },
      { keepActive: true },
      { archived: true },
      { settledAt: 5 },
      { role: "queen" as const },
    ]) expect(shouldAutoSettle(bee(100, extra), now, 72)).toBe(false);
  });

  test("keeps sessions that are working or waiting for the user", () => {
    const request = { id: "r", toolName: "Bash", title: "Run", input: {}, canAlwaysAllow: true };
    for (const extra of [{ busy: true }, { compacting: true }, { permissionRequests: [request] }])
      expect(shouldAutoSettle(bee(100, extra), now, 72)).toBe(false);
  });
});
