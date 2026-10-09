import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { rpc } from "../rpc";

// Class names for each markdown element. Dark theme, compact like a chat app.
const components: Components = {
  h1: ({ children }) => <h1 className="mt-3 mb-1 font-heading text-xl font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-3 mb-1 font-heading text-lg font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-2 mb-1 font-heading text-base font-semibold">{children}</h3>,
  p: ({ children }) => <p className="mb-2 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-0.5 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-0.5 pl-5 last:mb-0">{children}</ol>,
  pre: ({ children }) => (
    <pre className="mb-2 overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs last:mb-0">{children}</pre>
  ),
  code: ({ className, children }) => {
    // Block code sits inside pre, which draws the box. Inline code gets a pill.
    if (className?.includes("language-") || String(children).includes("\n")) {
      return <code className={className}>{children}</code>;
    }
    return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{children}</code>;
  },
  // Web links open in the browser; local files open in the configured editor.
  // Neither should navigate away from Hive. Agent file links may include a line number.
  a: ({ children, href }) => (
    <a
      href={href}
      className="text-primary underline underline-offset-2"
      onClick={(e) => {
        e.preventDefault();
        if (!href) return;
        if (href.startsWith("/") && !href.startsWith("//")) {
          let path = href;
          try { path = decodeURIComponent(href); } catch { /* Keep literal percent signs in file names. */ }
          rpc.request.openInEditor({ path: path.replace(/:\d+(?::\d+)?$/, "") });
        } else {
          rpc.request.openExternal({ url: href });
        }
      }}
    >
      {children}
    </a>
  ),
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

// Renders a markdown string as styled HTML. Used for assistant text and hive reports.
export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  );
}
