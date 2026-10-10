import { expect, test } from "bun:test";
import { insertSlash, replaceSlashToken, slashTokenAt } from "./slash";

test("slashTokenAt finds the slash word under the cursor", () => {
  expect(slashTokenAt("/", 1)).toEqual({ start: 0, end: 1, query: "" });
  expect(slashTokenAt("/rev", 4)).toEqual({ start: 0, end: 4, query: "rev" });
  expect(slashTokenAt("fix this /rev please", 13)).toEqual({ start: 9, end: 13, query: "rev" });
  expect(slashTokenAt("a\n/com", 6)).toEqual({ start: 2, end: 6, query: "com" });
  // The query is only what sits before the cursor; the token still ends at the word end.
  expect(slashTokenAt("/review", 3)).toEqual({ start: 0, end: 7, query: "re" });
  expect(slashTokenAt("/vercel:deploy", 14)?.query).toBe("vercel:deploy");
});

test("slashTokenAt skips words that are not commands", () => {
  expect(slashTokenAt("hello", 5)).toBeNull();
  expect(slashTokenAt("a/b", 3)).toBeNull();
  expect(slashTokenAt("see http://x", 12)).toBeNull();
  expect(slashTokenAt("open /src/app", 9)).toBeNull();
  expect(slashTokenAt("open /src/app", 13)).toBeNull();
  expect(slashTokenAt("/rev now", 8)).toBeNull();
});

test("replaceSlashToken swaps only the token and keeps the rest", () => {
  const text = "please /rev the diff";
  expect(replaceSlashToken(text, slashTokenAt(text, 11)!, "review")).toEqual({
    text: "please /review the diff",
    cursor: 15,
  });
  expect(replaceSlashToken("/co", slashTokenAt("/co", 3)!, "compact")).toEqual({
    text: "/compact ",
    cursor: 9,
  });
});

test("insertSlash adds a space after a word", () => {
  expect(insertSlash("", 0)).toEqual({ text: "/", cursor: 1 });
  expect(insertSlash("fix it", 6)).toEqual({ text: "fix it /", cursor: 8 });
  expect(insertSlash("fix ", 4)).toEqual({ text: "fix /", cursor: 5 });
  expect(insertSlash("ab", 1)).toEqual({ text: "a /b", cursor: 3 });
});
