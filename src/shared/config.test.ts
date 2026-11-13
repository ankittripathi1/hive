import { expect, test } from "bun:test";
import { uiSizePixels } from "./config";

test("saved percentage sizes retain their equivalent pixel size", () => {
  expect([85, 90, 100, 110, 120, 135].map(uiSizePixels)).toEqual([13.6, 14.4, 16, 17.6, 19.2, 21.6]);
});

test("pixel sizes are stable when settings are loaded repeatedly", () => {
  for (const size of [12, 14, 16, 17.6, 20, 24]) {
    expect(uiSizePixels(size)).toBe(size);
    expect(uiSizePixels(uiSizePixels(size))).toBe(size);
  }
});

test("missing and invalid sizes fall back to a readable default", () => {
  for (const size of [undefined, NaN, Infinity, 0, -1, 11, 25, 500]) {
    expect(uiSizePixels(size)).toBe(16);
  }
});
