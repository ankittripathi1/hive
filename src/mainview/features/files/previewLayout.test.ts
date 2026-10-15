import { expect, test } from "bun:test";
import { previewLayout } from "./previewLayout";

test("stacks the preview based on the actual space left after both sidebars", () => {
  expect(previewLayout(700, 1000)).toEqual({ stacked: true, size: "45%" });
  expect(previewLayout(839, 1000).stacked).toBe(true);
  expect(previewLayout(840, 1000)).toEqual({ stacked: false, size: 420 });
});

test("a saved wide preview cannot squeeze the chat below 420 pixels", () => {
  expect(previewLayout(1000, 1400)).toEqual({ stacked: false, size: 580 });
  expect(previewLayout(1200, 100).size).toBe(320);
  expect(previewLayout(1200, NaN).size).toBe(504);
});
