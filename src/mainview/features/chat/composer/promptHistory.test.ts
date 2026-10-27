import { expect, test } from "bun:test";
import { stepHistory } from "./promptHistory";

const history = ["first", "second"];

test("up starts at the newest prompt and stops at the oldest", () => {
  expect(stepHistory(history, null, "up")).toEqual({ at: 1, text: "second" });
  expect(stepHistory(history, 1, "up")).toEqual({ at: 0, text: "first" });
  expect(stepHistory(history, 0, "up")).toBeNull();
  expect(stepHistory([], null, "up")).toBeNull();
});

test("down moves forward and empties the box past the newest prompt", () => {
  expect(stepHistory(history, 0, "down")).toEqual({ at: 1, text: "second" });
  expect(stepHistory(history, 1, "down")).toEqual({ at: null, text: "" });
  expect(stepHistory(history, null, "down")).toBeNull();
});
