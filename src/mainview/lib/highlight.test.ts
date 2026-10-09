import { expect, test } from "bun:test";
import { highlightLines } from "./highlight";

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
