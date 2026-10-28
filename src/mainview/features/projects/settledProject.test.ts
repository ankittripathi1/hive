import { expect, test } from "bun:test";
import type { Bee } from "@shared/bee";
import { isSettledProject } from "./settledProject";

const session = (extra: Partial<Bee> = {}): Bee => ({
  role: "worker", cwd: "/project", archived: false, busy: false,
  permissionRequests: [], settledAt: 1, ...extra,
} as Bee);

test("projects settle when all remaining sessions are settled", () => {
  expect(isSettledProject("/project", [session(), session({ archived: true, settledAt: undefined })])).toBe(true);
  expect(isSettledProject("/project", [session(), session({ settledAt: undefined })])).toBe(false);
});

test("empty projects and projects with only archived or unrelated sessions stay available", () => {
  for (const bees of [[], [session({ archived: true })], [session({ cwd: "/other" })], [session({ role: "queen" })]]) {
    expect(isSettledProject("/project", bees)).toBe(false);
  }
});

test("pinned sessions, ongoing work and approvals keep a project visible", () => {
  for (const extra of [{ pinned: true }, { busy: true }, { compacting: true }, { permissionRequests: [{}] }]) {
    expect(isSettledProject("/project", [session(extra as Partial<Bee>)])).toBe(false);
  }
});
