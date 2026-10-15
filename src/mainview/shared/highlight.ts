import hljs from "highlight.js/lib/common";

const extensions: Record<string, string> = {
  js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
  ts: "typescript", tsx: "typescript", json: "json", css: "css", html: "xml",
  htm: "xml", xml: "xml", svg: "xml", vue: "xml", svelte: "xml",
  py: "python", rb: "ruby", rs: "rust", go: "go", java: "java",
  c: "c", h: "c", cpp: "cpp", hpp: "cpp", cs: "csharp", swift: "swift",
  sh: "bash", zsh: "bash", bash: "bash", yml: "yaml", yaml: "yaml",
  md: "markdown", mdx: "markdown", sql: "sql", php: "php", ini: "ini", toml: "ini",
};

export function codeLanguage(path: string): string | undefined {
  const name = path.split("/").pop()?.toLowerCase() ?? "";
  if (name === "dockerfile") return "dockerfile";
  return extensions[name.split(".").pop() ?? ""];
}

function escapeCode(code: string): string {
  return code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

// Only highlighter-generated, escaped markup reaches the code viewer.
// Balance spans at each newline so multiline strings/comments survive row rendering.
export function highlightLines(code: string, path: string): string[] {
  const language = codeLanguage(path);
  let html = escapeCode(code);
  if (language && hljs.getLanguage(language) && code.length <= 100_000) {
    try { html = hljs.highlight(code, { language, ignoreIllegals: true }).value; }
    catch { /* Unsupported syntax remains readable as escaped plain text. */ }
  }
  const lines: string[] = [];
  const spans: string[] = [];
  let line = "";
  for (const part of html.split(/(<span[^>]*>|<\/span>|\n)/)) {
    if (part === "\n") {
      lines.push(line + "</span>".repeat(spans.length));
      line = spans.join("");
    } else {
      if (part.startsWith("<span")) spans.push(part);
      else if (part === "</span>") spans.pop();
      line += part;
    }
  }
  lines.push(line);
  return lines;
}
