import { Button } from "@/components/ui/button";
import type { PermissionAnswer, PermissionRequest } from "../../shared/bee";

type Props = {
  request: PermissionRequest;
  onAnswer: (answer: PermissionAnswer) => void;
};

// Asks the user whether the bee may use a tool. The bee waits until they answer.
// Shows the command for shell calls, and the raw input for other tools.
export function PermissionPrompt({ request, onAnswer }: Props) {
  const input = request.input as Record<string, unknown>;
  const detail = typeof input?.command === "string" ? input.command : JSON.stringify(request.input, null, 2);

  return (
    <section aria-label="Approval needed" className="hive-approval-arrive mb-3 space-y-3 rounded-xl border border-ask/40 bg-ask/5 p-4 text-sm">
      <div>
        <div role="status" className="mb-1 text-xs font-semibold text-ask">Approval needed</div>
        <div className="font-medium">{request.title}</div>
        {request.description && <div className="text-muted-foreground">{request.description}</div>}
      </div>
      <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap break-words">{detail}</pre>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onAnswer("allow")}>
          Allow once
        </Button>
        {request.canAlwaysAllow && (
          <Button size="sm" variant="secondary" onClick={() => onAnswer("always")}>
            Always allow in this session
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => onAnswer("deny")}>
          Deny
        </Button>
      </div>
    </section>
  );
}
