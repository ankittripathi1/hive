import { expect, test } from "bun:test";
import { CONTEXT_CELLS, contextField, contextMeter } from "./contextMeter";

test("context cells represent the current window, including empty and overfull readings", () => {
  expect(contextMeter({ used: 50000, window: 200000, measuredAt: 0 })).toEqual({ used: 50000, limit: 200000, remaining: 150000, percent: 25, filled: 54 });
  expect(contextMeter({ used: 0, window: 200000, measuredAt: 0 })?.filled).toBe(0);
  expect(contextMeter({ used: 250000, window: 200000, measuredAt: 0 })).toMatchObject({ used: 250000, remaining: 0, percent: 100, filled: CONTEXT_CELLS });
});

test("category cells exclude deferred tools and distinguish the compaction reserve", () => {
  const field = contextField({ used: 50000, window: 200000, measuredAt: 0, categories: [
    { name: "Messages", tokens: 40000, kind: "used" },
    { name: "Memory files", tokens: 10000, kind: "used" },
    { name: "Compaction buffer", tokens: 10000, kind: "buffer" },
    { name: "Deferred tools", tokens: 300000, kind: "deferred" },
  ] });
  expect(field.cells.filter((part) => part !== null && field.parts[part].kind === "used")).toHaveLength(54);
  expect(field.cells.filter((part) => part === 2)).toHaveLength(11);
  expect(field.cells).not.toContain(3);
  expect(field.parts.at(-1)).toEqual({ name: "Available space", tokens: 140000, kind: "free" });
});

test("a partial category breakdown keeps the remaining session usage visible", () => {
  const field = contextField({ used: 50000, window: 200000, measuredAt: 0, categories: [
    { name: "Memory files", tokens: 10000, kind: "used" },
  ] });
  expect(field.parts).toContainEqual({ name: "Other session context", tokens: 40000, kind: "used" });
  expect(field.cells.filter((part) => part !== null)).toHaveLength(54);
});

test("missing or invalid provider readings stay unknown rather than displaying an empty window", () => {
  expect(contextMeter()).toBeUndefined();
  for (const [used, window] of [[10, 0], [NaN, 200000], [-1, 200000], [10, Infinity]]) {
    expect(contextMeter({ used, window, measuredAt: 0 })).toBeUndefined();
  }
});
