import { useState } from "react";
import { Copy, Terminal } from "lucide-react";
import { cn } from "@/shared/utils";

export function TerminalBlock({ command, output, status, cwd }: { command: string; output?: string; status: "running" | "complete" | "error" | "approval"; cwd?: string }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const label = { running: "Running", complete: "Completed", error: "Failed", approval: "Awaiting approval" }[status];
  return <section data-slot="terminal-block" className="min-w-0 overflow-hidden rounded-lg border text-xs">
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
      <Terminal aria-hidden="true" className="size-3.5" />
      <span className="font-medium">Terminal</span>
      <span role="status" className={cn("text-muted-foreground", status === "error" && "text-destructive")}>{label}</span>
      <button type="button" aria-label="Copy command" title="Copy command" className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" onClick={async () => {
        try { await navigator.clipboard.writeText(command); setCopied(true); setCopyError(""); }
        catch { setCopied(false); setCopyError("Could not copy. Select the command to copy it manually."); }
      }}><Copy aria-hidden="true" className="size-3" />{copied ? "Copied" : "Copy"}</button>
    </div>
    {cwd && <p className="break-all border-b px-3 py-1.5 font-mono text-muted-foreground">{cwd}</p>}
    <div tabIndex={0} aria-label="Terminal command and output" className="max-h-80 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <pre className="min-w-0 whitespace-pre-wrap break-words p-3 font-mono text-[0.6875rem] leading-relaxed"><span className="text-muted-foreground">$ </span>{command}{output !== undefined && <>{"\n\n"}<span className={status === "error" ? "text-destructive" : undefined}>{output || "(no output)"}</span></>}</pre>
    </div>
    {copyError && <p role="alert" className="px-3 pb-2 text-destructive">{copyError}</p>}
  </section>;
}
