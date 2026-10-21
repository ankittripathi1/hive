import { expect, test } from "bun:test";
import { planEvents, turnInput } from "./codex";
import { readAgentPlan } from "../../shared/agentPlan";

test("Codex plan notifications become saved, completed tool snapshots", () => {
  const input = { turnId: "turn-1", explanation: null, plan: [{ step: "Implement", status: "inProgress" }] };
  const events = planEvents(input);
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ type: "tool_call", name: "update_plan", input });
  expect(events[1]).toMatchObject({ type: "tool_result", isError: false });
  if (events[0]?.type !== "tool_call" || events[1]?.type !== "tool_result") throw new Error("Missing plan events");
  expect(events[1].id).toBe(events[0].id);
  expect(readAgentPlan(events[0].name, events[0].input)?.steps[0]?.status).toBe("in_progress");
  expect(planEvents(input)[0]).not.toEqual(events[0]);
  expect(planEvents({ plan: [{ step: "Missing status" }] })).toEqual([]);
});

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
