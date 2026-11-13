import { useMemo, useState } from "react";
import { Copy, Terminal } from "lucide-react";
import { cn } from "@/shared/utils";
import { Button } from "@/shared/ui/button";
import { highlightCode } from "@/shared/highlight";

export function TerminalBlock({ command, output, status, cwd }: { command: string; output?: string; status: "running" | "complete" | "error" | "approval"; cwd?: string }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const highlighted = useMemo(() => highlightCode(command, "bash"), [command]);
  const label = { running: "Running", complete: "Completed", error: "Failed", approval: "Awaiting approval" }[status];
  return <section data-slot="terminal-block" className="min-w-0 overflow-hidden rounded-lg border text-xs">
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
      <Terminal aria-hidden="true" className="size-3.5" />
      <span className="font-medium">Terminal</span>
      <span role="status" className={cn("text-muted-foreground", status === "error" && "text-destructive")}>{label}</span>
      <Button type="button" variant="quiet" size="xs" aria-label="Copy command" title="Copy command" className="ml-auto px-1.5 font-normal" onClick={async () => {
        try { await navigator.clipboard.writeText(command); setCopied(true); setCopyError(""); }
        catch { setCopied(false); setCopyError("Could not copy. Select the command to copy it manually."); }
      }}><Copy aria-hidden="true" className="size-3" />{copied ? "Copied" : "Copy"}</Button>
    </div>
    {cwd && <p className="break-all border-b px-3 py-1.5 font-mono text-muted-foreground">{cwd}</p>}
    <div tabIndex={0} aria-label="Terminal command and output" className="max-h-80 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <pre className="code-syntax min-w-0 whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed"><span aria-hidden="true" className="text-muted-foreground">$ </span><code dangerouslySetInnerHTML={{ __html: highlighted }} />{output !== undefined && <>{"\n\n"}<span className={status === "error" ? "text-destructive" : undefined}>{output || "(no output)"}</span></>}</pre>
    </div>
    {copyError && <p role="alert" className="px-3 pb-2 text-destructive">{copyError}</p>}
  </section>;
}
