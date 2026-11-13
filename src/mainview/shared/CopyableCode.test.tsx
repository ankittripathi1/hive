import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CopyableCode } from "./CopyableCode";

test("chat fences render shell and Markdown syntax with a language label and copy action", () => {
  const shell = renderToStaticMarkup(<CopyableCode><code className="language-sh">{'echo "$HOME"\n'}</code></CopyableCode>);
  expect(shell).toContain("hljs-built_in");
  expect(shell).toContain("hljs-variable");
  expect(shell).toContain('aria-label="Copy code block"');
  expect(shell).toContain(">sh</span>");
  const markdown = renderToStaticMarkup(<CopyableCode><code className="language-markdown">{"# A blog post\n\n**Read this**\n"}</code></CopyableCode>);
  expect(markdown).toContain("hljs-section");
  expect(markdown).toContain("hljs-strong");
});

test("unlabeled code stays literal and HTML in source cannot become an element", () => {
  const html = renderToStaticMarkup(<CopyableCode><code>{'<script>alert("hello")</script>\n'}</code></CopyableCode>);
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain(">Code</span>");
});
