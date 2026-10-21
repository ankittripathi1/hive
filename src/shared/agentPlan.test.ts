import { expect, test } from "bun:test";
import { readAgentPlan } from "./agentPlan";

test("provider plans preserve actual step statuses, including non-sequential completion", () => {
  expect(readAgentPlan("update_plan", { explanation: "Keep changes small", plan: [
    { step: "Read", status: "completed" },
    { step: "Build", status: "inProgress" },
    { step: "Check", status: "pending" },
  ] })).toEqual({ explanation: "Keep changes small", steps: [
    { label: "Read", status: "completed" },
    { label: "Build", status: "in_progress" },
    { label: "Check", status: "pending" },
  ] });
  expect(readAgentPlan("TodoWrite", { todos: [
    { content: "Read", status: "pending", activeForm: "Reading" },
    { content: "Check", status: "completed" },
  ] })?.steps.map((step) => step.status)).toEqual(["pending", "completed"]);
});

test("unrelated tools and malformed plans fall back to the ordinary tool display", () => {
  expect(readAgentPlan("shell", { plan: [] })).toBeNull();
  expect(readAgentPlan("update_plan", { plan: [{ step: "Read", status: "unknown" }] })).toBeNull();
  expect(readAgentPlan("TodoWrite", { todos: [{ status: "completed" }] })).toBeNull();
  expect(readAgentPlan("TodoWrite", null)).toBeNull();
  expect(readAgentPlan("update_plan", { plan: [] })?.steps).toEqual([]);
});
