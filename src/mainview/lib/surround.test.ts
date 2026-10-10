import { expect, test } from "bun:test";
import { changeSurround, deleteSurround, wrap, type Change } from "./surround";

// Applies changes to text, last one first so earlier offsets stay right.
function apply(text: string, changes: Change[] | null): string {
  if (!changes) return text;
  return [...changes].sort((a, b) => b.from - a.from).reduce((t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to), text);
}

test("wrap adds the pair, with spaces for an opening bracket", () => {
  expect(apply("a word b", wrap(2, 6, "*"))).toBe("a *word* b");
  expect(apply("a word b", wrap(2, 6, ")"))).toBe("a (word) b");
  expect(apply("a word b", wrap(2, 6, "("))).toBe("a ( word ) b");
  expect(apply("a word b", wrap(2, 6, "B"))).toBe("a {word} b");
});

test("deleteSurround finds quotes on the line from inside or on either quote", () => {
  expect(apply('say "hi there" now', deleteSurround('say "hi there" now', 7, '"'))).toBe("say hi there now");
  expect(apply('say "hi" now', deleteSurround('say "hi" now', 4, '"'))).toBe("say hi now");
  expect(apply('say "hi" now', deleteSurround('say "hi" now', 7, '"'))).toBe("say hi now");
  expect(deleteSurround('"a"\nb', 4, '"')).toBeNull();
});

test("deleteSurround picks the nearest bracket pair and skips nested ones", () => {
  const text = "f(a, (b), c)";
  expect(apply(text, deleteSurround(text, 2, ")"))).toBe("fa, (b), c");
  expect(apply(text, deleteSurround(text, 6, ")"))).toBe("f(a, b, c)");
  expect(apply(text, deleteSurround(text, 11, ")"))).toBe("fa, (b), c");
  expect(apply("( x )", deleteSurround("( x )", 2, "("))).toBe("x");
});

test("changeSurround swaps one pair for another", () => {
  expect(apply('"hi"', changeSurround('"hi"', 1, '"', "'"))).toBe("'hi'");
  expect(apply("( hi )", changeSurround("( hi )", 3, "(", "]"))).toBe("[hi]");
  expect(apply("[hi]", changeSurround("[hi]", 1, "]", "*"))).toBe("*hi*");
  expect(changeSurround("hi", 1, '"', "'")).toBeNull();
});
