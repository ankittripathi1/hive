import { expect, test } from "bun:test";
import { toolChanges } from "./toolChanges";

test("edit previews preserve empty inserts/deletions and accept pending Codex changes", () => {
  expect(toolChanges("Edit", { file_path: "a.ts", old_string: "", new_string: "new" })).toEqual([{ path: "a.ts", diff: "+new" }]);
  expect(toolChanges("Edit", { file_path: "a.ts", old_string: "old", new_string: "" })).toEqual([{ path: "a.ts", diff: "-old" }]);
  expect(toolChanges("apply_patch", { changes: [{ path: "a.ts", diff: "-old\n+new", kind: "update" }] })).toEqual([{ path: "a.ts", diff: "-old\n+new" }]);
  expect(toolChanges("apply_patch", [null])).toEqual([]);
  expect(toolChanges("Edit", {})).toEqual([]);
});
