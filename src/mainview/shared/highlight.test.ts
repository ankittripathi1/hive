import { expect, test } from "bun:test";
import { highlightCode, highlightLines } from "./highlight";

test("fence language aliases highlight shell commands, TSX and Markdown", () => {
  expect(highlightCode('echo "$HOME"', "shell")).toContain("hljs-built_in");
  expect(highlightCode("const count: number = 1;", "tsx")).toContain("hljs-keyword");
  expect(highlightCode("# Blog title\n\n**Important** [link](https://example.com)", "md")).toContain("hljs-section");
});

test("unknown languages and oversized code remain escaped plain text", () => {
  expect(highlightCode("<script>alert(1)</script>", "unknown")).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(highlightCode("const x = 1;".repeat(10000), "js")).not.toContain("<span");
});

test("source HTML stays escaped and multiline highlighting is balanced per row", () => {
  expect(highlightLines('<img src=x onerror="alert(1)">', "unknown.txt")[0]).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  expect(highlightLines('<img src=x onerror="alert(1)">', "test.html")[0]).not.toContain("<img");
  const lines = highlightLines("/* first\nsecond */\nconst count = 1;", "test.ts");
  expect(lines).toHaveLength(3);
  expect(lines[1]).toContain("hljs-comment");
  expect(lines[2]).toContain("hljs-keyword");
  for (const line of lines) {
    expect((line.match(/<span/g) ?? []).length).toBe((line.match(/<\/span>/g) ?? []).length);
  }
});
