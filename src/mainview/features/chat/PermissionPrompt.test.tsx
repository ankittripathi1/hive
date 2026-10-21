import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PermissionPrompt } from "./PermissionPrompt";
import { TerminalBlock } from "@/shared/assistant-ui/terminal-block";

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
  expect(html).toContain("echo &lt;unsafe&gt;");
  expect(html).toContain("Always allow in this session");
  const failed = renderToStaticMarkup(<TerminalBlock command="bun test" output="Assertion failed" status="error" />);
  expect(failed).toContain("Failed");
  expect(failed).toContain("Assertion failed");
  expect(failed).toContain('aria-label="Copy command"');
});
