import { useContext, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { OpenFileContext } from "@/features/files/FilePreview";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CITATION_TAG, remarkCitations } from "./citations";
import { InlineCitation } from "./InlineCitation";
import { rpc } from "@/rpc";

// Shared document typography with room between paragraphs and sections.
const components: Components = {
  h1: ({ children }) => <h1 className="mt-6 mb-3 first:mt-0 font-heading text-xl font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-6 mb-3 first:mt-0 font-heading text-lg font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-5 mb-2 first:mt-0 font-heading text-base font-semibold">{children}</h3>,
  p: ({ children }) => <p className="mb-4 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-2 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-2 pl-5 last:mb-0">{children}</ol>,
  pre: CodeBlock,
  code: ({ className, children }) => {
    // Block code sits inside pre, which draws the box. Inline code gets a pill.
    if (className?.includes("language-") || String(children).includes("\n")) {
      return <code className={className}>{children}</code>;
    }
    return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{children}</code>;
  },
  a: FileLink,
  // Source links grouped by remarkCitations.
  ...({ [CITATION_TAG]: InlineCitation } as Components),
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto last:mb-0">
      <table className="w-full text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border bg-muted/40 px-3 py-2 text-left align-top font-medium">{children}</th>,
  td: ({ children }) => <td className="border px-3 py-2 align-top leading-relaxed">{children}</td>,
  blockquote: ({ children }) => (
    <blockquote className="mb-2 border-l-2 pl-3 text-muted-foreground italic last:mb-0">{children}</blockquote>
  ),
};

// Copy the rendered code's text, keeping whitespace and excluding the toolbar.
function CodeBlock({ children }: React.ComponentProps<"pre">) {
  const code = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="mb-2 min-w-0 rounded-md bg-muted last:mb-0">
      <div className="flex justify-end px-2 pt-1.5">
        <button
          type="button"
          aria-label="Copy code block"
          title="Copy code block"
          className="flex h-6 items-center gap-1 rounded px-1.5 text-xs text-muted-foreground hover:bg-background/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code.current?.textContent ?? "");
              setStatus("copied");
            } catch {
              setStatus("error");
            }
          }}
        >
          {status === "copied" ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
          <span role="status">{status === "copied" ? "Copied" : status === "error" ? "Couldn't copy. Try again" : "Copy"}</span>
        </button>
      </div>
      <pre ref={code} className="overflow-x-auto px-4 pt-1 pb-4 font-mono text-xs">{children}</pre>
    </div>
  );
}

// Renders a markdown string as styled HTML. Used for assistant text and hive reports.
export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm, remarkCitations]} components={components}>
      {children}
    </ReactMarkdown>
  );
}

// Keep local file links inside the project preview; web links still use the browser.
function FileLink({ children, href }: React.ComponentProps<"a">) {
  const openFile = useContext(OpenFileContext);
  return <a href={href} className="text-primary underline underline-offset-2" onClick={(event) => {
    event.preventDefault();
    if (!href) return;
    let path = href;
    try { path = decodeURIComponent(href); } catch { /* Literal percent signs in file names. */ }
    const location = /(?::(\d+)(?::\d+)?|#L(\d+)(?:-L?\d+)?)$/.exec(path);
    const file = { path: location ? path.slice(0, location.index) : path, line: location ? Number(location[1] ?? location[2]) : undefined };
    if (!file.path.startsWith("//") && !/^[a-z][a-z\d+.-]*:/i.test(file.path) && !file.path.startsWith("#")) {
      if (openFile) openFile(file);
      else if (file.path.startsWith("/")) void rpc.request.openInEditor({ path: file.path });
    } else if (!href.startsWith("#")) void rpc.request.openExternal({ url: href });
  }}>{children}</a>;
}
