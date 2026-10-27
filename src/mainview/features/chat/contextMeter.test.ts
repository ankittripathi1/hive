import { expect, test } from "bun:test";
import { CONTEXT_CELLS, contextMeter } from "./contextMeter";

test("context cells represent the current window, including empty and overfull readings", () => {
  expect(contextMeter({ used: 50000, window: 200000, measuredAt: 0 })).toEqual({ used: 50000, limit: 200000, remaining: 150000, percent: 25, filled: 54 });
  expect(contextMeter({ used: 0, window: 200000, measuredAt: 0 })?.filled).toBe(0);
  expect(contextMeter({ used: 250000, window: 200000, measuredAt: 0 })).toMatchObject({ used: 250000, remaining: 0, percent: 100, filled: CONTEXT_CELLS });
});

test("missing or invalid provider readings stay unknown rather than displaying an empty window", () => {
  expect(contextMeter()).toBeUndefined();
  for (const [used, window] of [[10, 0], [NaN, 200000], [-1, 200000], [10, Infinity]]) {
    expect(contextMeter({ used, window, measuredAt: 0 })).toBeUndefined();
  }
});
