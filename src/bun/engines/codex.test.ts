import { expect, test } from "bun:test";
import { turnInput } from "./codex";

const skills = new Map([["code-review", "/skills/code-review/SKILL.md"]]);

test("a known skill becomes a skill item and a $name message", () => {
  expect(turnInput("/code-review the auth change", [], skills)).toEqual([
    { type: "skill", name: "code-review", path: "/skills/code-review/SKILL.md" },
    { type: "text", text: "$code-review the auth change", text_elements: [] },
  ]);
  expect(turnInput("/code-review", [], skills)[1]).toMatchObject({ text: "$code-review" });
});

test("other text is sent as written", () => {
  expect(turnInput("/unknown thing", [], skills)).toEqual([
    { type: "text", text: "/unknown thing", text_elements: [] },
  ]);
  expect(turnInput("please /code-review", [], skills)).toHaveLength(1);
});
