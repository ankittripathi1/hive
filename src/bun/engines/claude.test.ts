import { expect, test } from "bun:test";
import { extraOptions } from "./claude";

test("the session's skill list becomes the SDK skills option", () => {
  expect(extraOptions({ skills: ["tdd"] }).skills).toEqual(["tdd"]);
  expect(extraOptions({ skills: [] }).skills).toEqual([]); // no skills at all
  expect(extraOptions({ skills: "all" }).skills).toBe("all");
  expect(extraOptions(undefined).skills).toBeUndefined();
});
