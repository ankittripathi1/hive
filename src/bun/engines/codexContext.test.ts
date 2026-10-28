import { expect, test } from "bun:test";
import { codexContext } from "./codexContext";

test("Codex keeps latest input, output and their included usage details", () => {
  const last = { inputTokens: 10000, cachedInputTokens: 8000, cacheWriteInputTokens: 500, outputTokens: 2000, reasoningOutputTokens: 1500 };
  const context = codexContext({ last, modelContextWindow: 200000 });
  expect(context).toMatchObject({ used: 12000, window: 200000, latestUsage: last });
  // Cache and reasoning counts are subsets, never extra occupied context.
  expect(context?.categories).toBeUndefined();
  expect(context?.estimated).toBeUndefined();
});

test("older Codex readings omit unavailable details but preserve reported zeroes", () => {
  expect(codexContext({ last: { inputTokens: 100, outputTokens: 0, cachedInputTokens: 0 }, modelContextWindow: 1000 })?.latestUsage).toEqual({ inputTokens: 100, outputTokens: 0, cachedInputTokens: 0 });
});

test("missing and invalid Codex readings don't replace the last valid context", () => {
  expect(codexContext({})).toBeUndefined();
  for (const [inputTokens, outputTokens, modelContextWindow] of [[-1, 0, 1000], [NaN, 0, 1000], [100, Infinity, 1000], [100, 0, 0], [100, 0, Infinity]]) {
    expect(codexContext({ last: { inputTokens, outputTokens }, modelContextWindow })).toBeUndefined();
  }
});
