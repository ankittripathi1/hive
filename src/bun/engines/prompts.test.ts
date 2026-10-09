import { expect, test } from "bun:test";
import { findPrompt } from "./prompts";

const history = ["fix it", "tool output", "brief\n\nfix it", "fix it", "other"];
const textOf = (entry: string) => (entry === "tool output" ? undefined : entry);

test("finds a prompt by text, counting repeats from the end, including one after a handoff brief", () => {
  expect(findPrompt(history, textOf, { text: "fix it", later: 0 })).toBe(3);
  expect(findPrompt(history, textOf, { text: "fix it", later: 1 })).toBe(2);
  expect(findPrompt(history, textOf, { text: "fix it", later: 3 })).toBe(-1);
  expect(findPrompt(history, textOf, { text: "", later: 0 })).toBe(-1);
});
