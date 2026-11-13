import { isValidElement, useContext, useEffect, useId, useState } from "react";
import { OpenFileContext } from "@/features/files/FilePreview";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CITATION_TAG, remarkCitations } from "./citations";
import { InlineCitation } from "./InlineCitation";
import { rpc } from "@/rpc";
import { CopyableCode } from "./CopyableCode";

// Shared document typography with room between paragraphs and sections.
const components: Components = {
  h1: ({ children }) => <h1 className="mt-6 mb-3 first:mt-0 text-[1.5em] font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-6 mb-3 first:mt-0 text-[1.25em] font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-5 mb-2 first:mt-0 text-[1.125em] font-semibold">{children}</h3>,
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

// Draws mermaid fences as diagrams. Every other block gets the copyable code box.
function CodeBlock(props: React.ComponentProps<"pre">) {
  const child = props.children;
  if (isValidElement<{ className?: string; children?: React.ReactNode }>(child)
    && child.props.className?.includes("language-mermaid")) {
    return <MermaidDiagram source={String(child.props.children ?? "")} fallback={<CopyableCode {...props} />} />;
  }
  return <CopyableCode {...props} />;
}

// Renders mermaid source to SVG. Shows the fallback while loading and when the source does not parse,
// for example while a chat reply is still streaming the diagram in.
function MermaidDiagram({ source, fallback }: { source: string; fallback: React.ReactNode }) {
  const id = "mermaid-" + useId().replace(/[^a-zA-Z0-9-]/g, "");
  const [svg, setSvg] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { default: mermaid } = await import("mermaid");
      const dark = document.documentElement.classList.contains("dark");
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, theme: dark ? "dark" : "default" });
      try {
        if (!(await mermaid.parse(source, { suppressErrors: true }))) throw new Error("Invalid mermaid");
        const result = await mermaid.render(id, source);
        if (!cancelled) setSvg(result.svg);
      } catch {
        if (!cancelled) setSvg(undefined);
      }
    })();
    return () => { cancelled = true; };
  }, [id, source]);

  if (!svg) return fallback;
  return <div className="mb-2 flex justify-center overflow-x-auto last:mb-0" dangerouslySetInnerHTML={{ __html: svg }} />;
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
