import { expect, test } from "bun:test";
import { paneWidth } from "./paneWidth";

test("resizing preserves room for both the conversation and inspector", () => {
  expect(paneWidth(100, 1200)).toBe(320);
  expect(paneWidth(1100, 1200)).toBe(840);
  expect(paneWidth(500, 1200)).toBe(500);
});

test("narrow windows keep both panes within the available space", () => {
  expect(paneWidth(500, 600)).toBe(300);
  expect(paneWidth(500, 300)).toBe(150);
  expect(paneWidth(500, 0)).toBe(0);
});
