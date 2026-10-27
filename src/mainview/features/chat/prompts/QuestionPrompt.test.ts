import { describe, expect, test } from "bun:test";
import { buildAnswers, parseQuestions } from "./QuestionPrompt";

const input = {
  questions: [
    { question: "Which db?", header: "DB", multiSelect: false, options: [{ label: "Postgres" }, { label: "SQLite" }] },
    { question: "Which tools?", header: "Tools", multiSelect: true, options: [{ label: "Lint" }, { label: "Tests" }] },
  ],
};

describe("QuestionPrompt", () => {
  test("parseQuestions rejects input without questions", () => {
    expect(parseQuestions({})).toBeNull();
    expect(parseQuestions({ questions: [{ options: [] }] })).toBeNull();
  });

  test("buildAnswers waits for every question, then joins picks", () => {
    const questions = parseQuestions(input)!;
    expect(buildAnswers(questions, [
      { labels: ["SQLite"], other: "", otherOn: false },
      { labels: [], other: "", otherOn: false },
    ])).toBeNull();
    expect(buildAnswers(questions, [
      { labels: [], other: " MySQL ", otherOn: true },
      { labels: ["Lint", "Tests"], other: "", otherOn: false },
    ])).toEqual({ "Which db?": "MySQL", "Which tools?": "Lint, Tests" });
  });

  test("an enabled Other answer must be filled in before submitting", () => {
    const questions = parseQuestions({ questions: [input.questions[1]] })!;
    expect(buildAnswers(questions, [{ labels: ["Tests"], other: "  ", otherOn: true }])).toBeNull();
    expect(buildAnswers(questions, [{ labels: ["Tests"], other: "  Docs  ", otherOn: true }])).toEqual({ "Which tools?": "Tests, Docs" });
  });

  test("malformed options do not silently disappear from the question", () => {
    for (const option of [null, {}, { label: "" }, { label: "  " }]) {
      expect(parseQuestions({ questions: [{ ...input.questions[0], options: [{ label: "SQLite" }, option] }] })).toBeNull();
    }
  });
});
