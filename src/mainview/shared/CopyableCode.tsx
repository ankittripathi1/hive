import { isValidElement, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./ui/button";
import { highlightCode } from "./highlight";

// Copy source text without the toolbar or syntax markup, including while streaming.
export function CopyableCode({ children }: React.ComponentProps<"pre">) {
  const code = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const child = isValidElement<{ className?: string; children?: React.ReactNode }>(children) ? children : undefined;
  const source = child ? String(child.props.children ?? "") : undefined;
  const language = /\blanguage-([^\s]+)/.exec(child?.props.className ?? "")?.[1];
  const html = useMemo(() => source === undefined ? undefined : highlightCode(source, language), [source, language]);

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="mb-4 min-w-0 overflow-hidden rounded-lg bg-muted/60 last:mb-0">
      <div className="flex items-center justify-between gap-3 bg-muted/50 px-3 py-1.5">
        <span className="truncate font-mono text-[10px] text-muted-foreground">{language || "Code"}</span>
        <Button type="button" variant="quiet" size="xs" aria-label="Copy code block" title="Copy code block" className="shrink-0 px-1.5 font-normal hover:bg-background/60" onClick={async () => {
          try {
            await navigator.clipboard.writeText(code.current?.textContent ?? "");
            setStatus("copied");
          } catch {
            setStatus("error");
          }
        }}>
          {status === "copied" ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
          <span role="status">{status === "copied" ? "Copied" : status === "error" ? "Couldn't copy. Try again" : "Copy"}</span>
        </Button>
      </div>
      <pre ref={code} tabIndex={0} aria-label={`${language || "Plain text"} code block`} className="code-syntax overflow-x-auto px-4 py-3 font-mono text-xs leading-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {html === undefined ? children : <code dangerouslySetInnerHTML={{ __html: html }} />}
      </pre>
    </div>
  );
}
