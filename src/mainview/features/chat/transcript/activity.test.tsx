import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ToolCard } from "./ToolCard";
import { RunActivity } from "@/shared/assistant-ui/run-activity";

test("the activity disclosure preserves ordered commentary and tool details", () => {
  const html = renderToStaticMarkup(<RunActivity status="complete" statusLabel="Worked" open onOpenChange={() => {}} entries={[
    { id: "comment", kind: "commentary", label: "Inspect the files", content: <p>Inspect the files</p> },
    { id: "test", kind: "tool", label: "Run tests", content: <ToolCard block={{ kind: "tool", id: "test", name: "shell", input: { command: "bun test" }, output: "passed" }} /> },
  ]} />);
  expect(html).toContain('data-slot="run-activity"');
  expect(html).toContain('data-slot="tool-call"');
  expect(html.indexOf("Inspect the files")).toBeLessThan(html.indexOf("bun test"));
});

test("failed and running tool calls never display the completed indicator", () => {
  const failed = renderToStaticMarkup(<ToolCard block={{ kind: "tool", id: "one", name: "shell", input: { command: "bun test" }, output: "failed", isError: true }} />);
  expect(failed).toContain('aria-label="Failed"');
  expect(failed).not.toContain('aria-label="Completed"');
  const running = renderToStaticMarkup(<ToolCard block={{ kind: "tool", id: "two", name: "shell", input: { command: "bun test" } }} />);
  expect(running).toContain("Running");
  expect(running).not.toContain('aria-label="Completed"');
});

test("decisions and the final answer remain visible when activity is collapsed", () => {
  const html = renderToStaticMarkup(<RunActivity status="requires-action" statusLabel="Needs your input" entries={[{ id: "one", kind: "tool", label: "Command", content: "Hidden command details" }]} open={false} onOpenChange={() => {}} attention={<button>Approve command</button>}><p>Visible answer</p></RunActivity>);
  expect(html).toContain("Approve command");
  expect(html).toContain("Visible answer");
  expect(html).not.toContain("Hidden command details");
});
