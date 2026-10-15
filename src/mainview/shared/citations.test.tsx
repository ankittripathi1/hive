import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { CITATION_TAG, remarkCitations } from "./citations";

// Renders markdown with the citation element shown as a readable marker.
function render(markdown: string) {
  return renderToStaticMarkup(
    <ReactMarkdown
      remarkPlugins={[remarkCitations]}
      components={{ [CITATION_TAG]: ({ sources }: { sources: string }) => `[cite ${JSON.parse(sources).map((s: { text: string }) => s.text).join("|")}]` } as never}
    >
      {markdown}
    </ReactMarkdown>,
  );
}

describe("remarkCitations", () => {
  test("groups links that close a paragraph", () => {
    expect(render("It woke in 1995. [BBC](https://bbc.co.uk/a), [Guardian](https://theguardian.com/b)"))
      .toBe("<p>It woke in 1995.[cite BBC|Guardian]</p>");
  });

  test("turns parenthesized links into a chip and drops the parentheses", () => {
    expect(render("The airport closed ([Wikipedia](https://en.wikipedia.org/x)) in 1997."))
      .toBe("<p>The airport closed[cite Wikipedia] in 1997.</p>");
  });

  test("keeps links inside a sentence, alone in a paragraph, or to local files", () => {
    expect(render("See [the docs](https://example.com) for more.")).toBe('<p>See <a href="https://example.com">the docs</a> for more.</p>');
    expect(render("[Montserrat](https://example.com)")).toBe('<p><a href="https://example.com">Montserrat</a></p>');
    expect(render("Changed it. [App.tsx](src/App.tsx)")).toBe('<p>Changed it. <a href="src/App.tsx">App.tsx</a></p>');
  });
});
