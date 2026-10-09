import { expect, test } from "bun:test";
import { splitDiffLines } from "./diff";

test("split diff aligns replacements and pads unequal change blocks", () => {
  const context = { kind: "ctx" as const, text: "unchanged", oldNo: 1, newNo: 1 };
  const removed = { kind: "del" as const, text: "before", oldNo: 2 };
  const added = { kind: "add" as const, text: "after", newNo: 2 };
  const extra = { kind: "add" as const, text: "extra", newNo: 3 };
  expect(splitDiffLines([context, removed, added, extra, context])).toEqual([
    { left: context, right: context },
    { left: removed, right: added },
    { left: undefined, right: extra },
    { left: context, right: context },
  ]);
  expect(splitDiffLines([removed])).toEqual([{ left: removed, right: undefined }]);
  expect(splitDiffLines([added])).toEqual([{ left: undefined, right: added }]);
});
