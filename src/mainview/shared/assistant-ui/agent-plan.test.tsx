import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentPlan } from "./agent-plan";
import { RunActivity } from "./run-activity";
import { latestAgentPlan } from "@shared/agentPlan";

test("chat shows the latest successful plan with real progress, independent of tool details", () => {
  const plan = latestAgentPlan([
    {
      kind: "tool",
      id: "old",
      name: "TodoWrite",
      input: { todos: [{ content: "Old plan", status: "pending" }] },
      output: "ok",
    },
    {
      kind: "tool",
      id: "new",
      name: "update_plan",
      input: {
        plan: [
          { step: "Read files", status: "completed" },
          { step: "Implement", status: "inProgress" },
          { step: "Verify", status: "pending" },
        ],
      },
      output: "Plan updated",
    },
    {
      kind: "tool",
      id: "failed",
      name: "TodoWrite",
      input: {
        todos: [{ content: "Failed replacement", status: "completed" }],
      },
      output: "failed",
      isError: true,
    },
  ]);
  expect(plan).not.toBeNull();
  const html = renderToStaticMarkup(
    <RunActivity
      status="complete"
      statusLabel="Worked"
      entries={[
        {
          id: "hidden",
          kind: "tool",
          label: "Plan update",
          content: "Hidden tool details",
        },
      ]}
      open={false}
      onOpenChange={() => {}}
      attention={<AgentPlan {...plan!} />}
    />,
  );
  expect(html).toContain('data-slot="agent-plan"');
  expect(html).toContain('aria-valuenow="33"');
  expect(html).toContain("1 of 3 completed");
  expect(html).toContain("Implement");
  expect(html).toContain("In progress");
  expect(html).not.toContain("Failed replacement");
  expect(html).not.toContain("Old plan");
  expect(html).not.toContain("Hidden tool details");
  expect(html.indexOf('data-slot="agent-plan"')).toBeGreaterThan(
    html.indexOf('data-slot="run-activity"'),
  );
});
