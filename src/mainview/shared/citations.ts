import type { Link, Paragraph, PhrasingContent, Root, Text } from "mdast";
import { visit } from "unist-util-visit";

export type Source = { url: string; text: string };

// The markdown element a citation group renders as. Markdown.tsx maps it to
// the chip, and the sources ride along as JSON in this attribute.
export const CITATION_TAG = "hive-citation";

const isWebLink = (node: PhrasingContent | undefined): node is Link =>
  node?.type === "link" && /^https?:\/\//i.test(node.url);
const isText = (node: PhrasingContent | undefined): node is Text => node?.type === "text";
const plain = (node: PhrasingContent): string =>
  "value" in node ? node.value : "children" in node ? node.children.map(plain).join("") : "";

// Turns source links into citation chips. A run of web links counts as a
// citation when it closes a paragraph or sits in parentheses, like
// "...in ash. [Wikipedia](…)" or "(…[BBC](…), [Guardian](…))". Links inside
// a sentence's words stay normal links.
export function remarkCitations() {
  return (tree: Root) => {
    visit(tree, "paragraph", (paragraph: Paragraph) => {
      paragraph.children = groupCitations(paragraph.children);
    });
  };
}

export function groupCitations(children: PhrasingContent[]): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  let i = 0;
  while (i < children.length) {
    const node = children[i];
    if (!isWebLink(node)) {
      out.push(node);
      i++;
      continue;
    }
    // Links next to each other, or split only by commas and spaces, cite together.
    const run = [node];
    let end = i + 1;
    for (;;) {
      let next = end;
      if (isText(children[next]) && /^[\s,;]*$/.test((children[next] as Text).value)) next++;
      const link = children[next];
      if (!isWebLink(link)) break;
      run.push(link);
      end = next + 1;
    }
    const before = out.at(-1);
    const after = children[end];
    const inParens = isText(before) && /\(\s*$/.test(before.value) && isText(after) && /^\s*\)/.test(after.value);
    const prose = out.some((n) => plain(n).trim());
    const closing = prose && children.slice(end).every((n) => isText(n) && /^[\s.]*$/.test(n.value));
    if (!inParens && !closing) {
      out.push(...children.slice(i, end));
      i = end;
      continue;
    }
    if (inParens) {
      before.value = before.value.replace(/\s*\(\s*$/, "");
      (after as Text).value = (after as Text).value.replace(/^\s*\)/, "");
    } else if (isText(before)) {
      before.value = before.value.replace(/\s+$/, "");
    }
    const sources: Source[] = run.map((link) => ({ url: link.url, text: plain(link) }));
    out.push({
      type: "citation",
      children: [],
      data: { hName: CITATION_TAG, hProperties: { sources: JSON.stringify(sources) } },
    } as unknown as PhrasingContent);
    i = end;
  }
  return out;
}

// A short site label, like "bbc.co.uk" for https://www.bbc.co.uk/news/1.
export function siteLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
