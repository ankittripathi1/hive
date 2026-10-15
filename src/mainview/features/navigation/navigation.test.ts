import { expect, test } from "bun:test";
import { visit, travel, type Navigation } from "./navigation";

const initial: Navigation = { entries: [{ view: { kind: "home" } }], index: 0 };
test("back and forward restore the project session", () => {
  const project = { view: { kind: "project", path: "/hive" }, selection: { kind: "bee", beeId: "one" } } as const;
  const history = visit(visit(initial, project), { view: { kind: "settings" } });
  const back = travel(history, -1);
  expect(back.entries[back.index]).toEqual(project);
  expect(travel(back, 1)).toEqual(history);
  expect(travel(initial, -1)).toEqual(initial);
});
test("a new destination after going back replaces forward history", () => {
  const history = visit(visit(initial, { view: { kind: "notes" } }), { view: { kind: "docs" } });
  const next = visit(travel(history, -1), { view: { kind: "settings" } });
  expect(next.entries.map((entry) => entry.view.kind)).toEqual(["home", "notes", "settings"]);
  expect(travel(next, 1)).toEqual(next);
  expect(visit(next, { view: { kind: "settings" } })).toEqual(next);
});

test("history skips destinations that no longer exist", () => {
  const history = visit(visit(initial, { view: { kind: "project", path: "/removed" } }), { view: { kind: "notes" } });
  const back = travel(history, -1, (destination) => destination.view.kind !== "project");
  expect(back.index).toBe(0);
  expect(travel(back, 1, (destination) => destination.view.kind !== "project").index).toBe(2);
});
