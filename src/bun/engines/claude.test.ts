import { expect, test } from "bun:test";
import { askUser } from "./claude";
import type { PermissionAnswer, PermissionRequest } from "../../shared/bee";

const input = {
  questions: [
    { question: "Which database?", header: "Database", multiSelect: false, options: [{ label: "SQLite", description: "Local" }, { label: "Postgres", description: "Server" }] },
  ],
};

const options = () => ({ toolUseID: "question-1", requestId: "control-question-1", signal: new AbortController().signal });

test("Claude receives the selected and typed answers alongside the original questions", async () => {
  let request: PermissionRequest | undefined;
  const answers = { "Which database?": "MySQL", "Which checks?": "Tests, Lint" };
  const result = await askUser(async (value) => { request = value; return { answers }; })("AskUserQuestion", input, options());
  expect(request).toMatchObject({ id: "question-1", toolName: "AskUserQuestion", input, canAlwaysAllow: false });
  expect(result).toMatchObject({ behavior: "allow", updatedInput: { ...input, answers } });
});

test("skipping or cancelling Claude's question does not invent an answer", async () => {
  const result = await askUser(async () => "deny")("AskUserQuestion", input, options());
  expect(result).toMatchObject({ behavior: "deny", message: "The user dismissed the question without answering." });
  expect(result).not.toHaveProperty("updatedInput");
});

test("ordinary tool approvals still support allow, deny, and session-only rules", async () => {
  const command = { command: "bun test" };
  const suggestions = [{ type: "addRules" as const, rules: [{ toolName: "Bash", ruleContent: "bun test" }], behavior: "allow" as const, destination: "projectSettings" as const }];
  for (const answer of ["allow", "deny", "always"] satisfies PermissionAnswer[]) {
    const result = await askUser(async () => answer)("Bash", command, { ...options(), suggestions });
    if (answer === "deny") expect(result?.behavior).toBe("deny");
    else expect(result).toMatchObject({ behavior: "allow", updatedInput: command });
    if (answer === "always") expect(result).toMatchObject({ updatedPermissions: [{ ...suggestions[0], destination: "session" }] });
  }
});
