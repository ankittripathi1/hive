import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PermissionPrompt } from "./PermissionPrompt";
import { TerminalBlock } from "@/shared/assistant-ui/terminal-block";

const questionRequest = {
  id: "question", toolName: "AskUserQuestion", title: "Claude has a question", canAlwaysAllow: false,
  input: { questions: [
    { question: "Which database?", header: "Database", multiSelect: false, options: [{ label: "SQLite", description: "A local database" }, { label: "Postgres" }] },
    { question: "Which checks?", multiSelect: true, options: [{ label: "Tests" }, { label: "Lint" }] },
  ] },
};

test("Claude questions render choices and typed answers instead of allow/deny", () => {
  const html = renderToStaticMarkup(<PermissionPrompt request={questionRequest} onAnswer={() => {}} />);
  expect(html).toContain('data-slot="question-card"');
  expect(html).toContain("Which database?");
  expect(html).toContain("A local database");
  expect(html).toContain('type="radio"');
  expect(html).toContain('type="checkbox"');
  expect(html).toContain('aria-label="Other answer for: Which database?"');
  expect(html).toContain("Send answers");
  expect(html).toContain("Skip");
  expect(html).not.toContain("Awaiting approval");
  expect(html).not.toContain("Always allow");
});

test("question cards have independent radio groups when two chat panes are open", () => {
  const html = renderToStaticMarkup(<><PermissionPrompt request={questionRequest} onAnswer={() => {}} /><PermissionPrompt request={{ ...questionRequest, id: "another-question" }} onAnswer={() => {}} /></>);
  const groups = [...html.matchAll(/type="radio" name="([^"]+)"/g)].map((match) => match[1]);
  expect(new Set(groups).size).toBe(2);
});

test("unrecognized question inputs retain the approval fallback", () => {
  const html = renderToStaticMarkup(<PermissionPrompt request={{ ...questionRequest, input: { questions: [null] } }} onAnswer={() => {}} />);
  expect(html).not.toContain('data-slot="question-card"');
  expect(html).toContain('data-slot="approval-card"');
});

test("file approvals show proposed changes and preserve request-wide permission scope", () => {
  const html = renderToStaticMarkup(<PermissionPrompt request={{ id: "edit", toolName: "apply_patch", title: "Change files", input: { changes: [{ path: "src/a.ts", diff: "-old\n+new" }] }, canAlwaysAllow: false }} onAnswer={() => {}} />);
  expect(html).toContain('data-slot="reviewable-diff"');
  expect(html).toContain('data-slot="code-diff"');
  expect(html).toContain("this entire edit request");
  expect(html).toContain("Allow these edits once");
  expect(html).toContain("Deny");
  expect(html).not.toContain("Always allow");
  expect(html).toContain('aria-label="1 additions, 1 deletions"');
});

test("shell approval and failed terminal output have explicit states and escape commands", () => {
  const html = renderToStaticMarkup(<PermissionPrompt request={{ id: "shell", toolName: "shell", title: "Run command", input: { command: "echo <unsafe>", cwd: "/project" }, canAlwaysAllow: true }} onAnswer={() => {}} />);
  expect(html).toContain("Awaiting approval");
  expect(html.replace(/<[^>]*>/g, "")).toContain("echo &lt;unsafe&gt;");
  expect(html).toContain("hljs-built_in");
  expect(html).not.toContain("<unsafe>");
  expect(html).toContain("Always allow in this session");
  const failed = renderToStaticMarkup(<TerminalBlock command="bun test" output="Assertion failed" status="error" />);
  expect(failed).toContain("Failed");
  expect(failed).toContain("Assertion failed");
  expect(failed).toContain('aria-label="Copy command"');
});
