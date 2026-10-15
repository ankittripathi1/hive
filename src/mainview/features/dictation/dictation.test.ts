import { expect, test } from "bun:test";
import { cleanDictation, moveDictation, placeDictation } from "./dictation";

const clean = (text: string, removeFillers = true) => cleanDictation(text, { removeFillers });

test("cleanDictation drops filler words but keeps real words", () => {
  expect(clean("Um, so I want to uh, fix the login bug.")).toBe("So I want to fix the login bug.");
  expect(clean("hmm the umbrella is mm-hmm here")).toBe("the umbrella is here");
  expect(clean("Um, so", false)).toBe("Um, so");
});

test("cleanDictation turns new line and new paragraph into breaks", () => {
  // Like iType, the command eats the punctuation the model puts around it.
  expect(clean("Fix the login. New line. email me")).toBe("Fix the login\nEmail me");
  expect(clean("first new paragraph second")).toBe("first\n\nSecond");
  // Not a command when it's part of the sentence.
  expect(clean("add a new line of code")).toBe("add a new line of code");
  expect(clean("start the new line")).toBe("start the new line");
});

test("cleanDictation removes the sentence before scratch that", () => {
  expect(clean("Fix the bug. Email me now. Scratch that, check the docs.")).toBe("Fix the bug. Check the docs.");
  expect(clean("delete everything scratch that")).toBe("");
});

test("cleanDictation writes spoken emails and URLs", () => {
  expect(clean("email me at john at the rate gmail dot com")).toBe("email me at john@gmail.com");
  expect(clean("mail ankit at gmail dot com please")).toBe("mail ankit@gmail.com please");
  expect(clean("open www dot hive app dot dev")).toBe("open www.hiveapp.dev");
  expect(clean("see hive dot dev slash docs")).toBe("see hive.dev/docs");
  expect(clean("go to docs dot google dot com")).toBe("go to docs.google.com");
});

test("cleanDictation leaves Hindi alone", () => {
  expect(clean("मुझे यह बग ठीक करना है")).toBe("मुझे यह बग ठीक करना है");
});

test("placeDictation inserts at the region with spaces around it", () => {
  const out = placeDictation("fix this", { start: 3, length: 0, consumed: 0 }, { final: "Um, the", volatile: "login" }, { removeFillers: true });
  expect(out.text).toBe("fix The login this");
  expect(out.region).toEqual({ start: 3, length: 10, consumed: 0 });
  expect(out.text.slice(out.volatile.from, out.volatile.to)).toBe("login");
});

test("placeDictation replaces its own text on each update and adds a space when done", () => {
  let text = "Hello";
  let region = { start: 5, length: 0, consumed: 0 };
  ({ text, region } = placeDictation(text, region, { final: "", volatile: "wor" }, { removeFillers: true }));
  expect(text).toBe("Hello wor");
  ({ text, region } = placeDictation(text, region, { final: "world.", volatile: "" }, { removeFillers: true, finished: true, addSpace: true }));
  expect(text).toBe("Hello world. ");
});

test("moveDictation drops the volatile words and starts a region at the caret", () => {
  // The user typed "!" at the start while "login" was still volatile.
  const old = "fix the login";
  const out = moveDictation(old, "!fix the login", 1, { from: 8, to: 13 }, 7);
  expect(out.text).toBe("!fix the ");
  expect(out.region).toEqual({ start: 1, length: 0, consumed: 7 });
  // Typing after the volatile words keeps them out too.
  const after = moveDictation(old, "fix the login!", 14, { from: 8, to: 13 }, 7);
  expect(after.text).toBe("fix the !");
  expect(after.caret).toBe(9);
});
