import { Button } from "@/shared/ui/button";
import type { PermissionAnswer, PermissionRequest } from "@shared/bee";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toolChanges } from "@shared/toolChanges";
import { CodeDiff } from "@/shared/assistant-ui/code-diff";
import { TerminalBlock } from "@/shared/assistant-ui/terminal-block";
import { QuestionPrompt, parseQuestions } from "./QuestionPrompt";

type Props = {
  request: PermissionRequest;
  onAnswer: (answer: PermissionAnswer) => void | Promise<void>;
};

// Asks the user whether the bee may use a tool. The bee waits until they answer.
// Shows the command for shell calls, and the raw input for other tools.
// Claude's AskUserQuestion shows as a question form instead.
export function PermissionPrompt({ request, onAnswer }: Props) {
  const questions = request.toolName === "AskUserQuestion" ? parseQuestions(request.input) : null;
  if (questions) return <QuestionPrompt questions={questions} onAnswer={onAnswer} />;
  return <ApprovalCard request={request} onAnswer={onAnswer} />;
}

function ApprovalCard({ request, onAnswer }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const input = request.input as Record<string, unknown>;
  const detail = typeof input?.command === "string" ? input.command : JSON.stringify(request.input, null, 2);
  const changes = toolChanges(request.toolName, request.input);
  const shell = request.toolName === "shell" || request.toolName === "Bash";
  async function answer(value: PermissionAnswer) {
    setPending(true);
    setError("");
    try { await onAnswer(value); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); setPending(false); }
  }

  return (
    <section data-slot="approval-card" aria-label="Approval needed" aria-busy={pending} className="hive-approval-arrive mb-3 min-w-0 space-y-3 rounded-xl border border-ask/40 bg-ask/5 p-4 text-sm">
      <div>
        <div role="status" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ask"><ShieldCheck aria-hidden="true" className="size-3.5" />{pending ? "Sending your decision…" : "Approval needed"}</div>
        <div className="break-words font-medium">{request.title}</div>
        <p className="mt-1 text-xs text-muted-foreground">{request.toolName} · The bee is waiting for your decision.</p>
        {request.description && <div className="mt-1 break-words text-muted-foreground">{request.description}</div>}
      </div>
      {changes.length > 0 ? <div data-slot="reviewable-diff" className="space-y-2">
        <p className="text-xs text-muted-foreground">Review all {changes.length} file{changes.length === 1 ? "" : "s"} below. Your decision applies to this entire edit request.</p>
        <div className="max-h-80 space-y-2 overflow-auto">{changes.map((change, i) => <CodeDiff key={`${change.path}:${i}`} path={change.path} text={change.diff} />)}</div>
      </div> : shell ? <TerminalBlock command={typeof input?.command === "string" ? input.command : "(command unavailable)"} status="approval" cwd={typeof input?.cwd === "string" ? input.cwd : undefined} /> : <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap break-words">{detail}</pre>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => void answer("allow")}>
          {changes.length ? "Allow these edits once" : "Allow once"}
        </Button>
        {request.canAlwaysAllow && (
          <Button size="sm" variant="muted" disabled={pending} onClick={() => void answer("always")}>
            Always allow in this session
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void answer("deny")}>
          Deny
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">Could not send your decision: {error}</p>}
    </section>
  );
}
