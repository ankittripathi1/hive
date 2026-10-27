import { expect, test } from "bun:test";
import { createTerminalResizer } from "./terminalResize";

test("animated size changes send one settled terminal resize instead of redrawing the prompt each frame", async () => {
  const sent: { cols: number; rows: number }[] = [];
  let fits = 0;
  const resizer = createTerminalResizer(() => true, () => { fits++; return { cols: 100, rows: 30 }; }, (size) => sent.push(size));
  try {
    for (let frame = 0; frame < 40; frame++) resizer.request();
    await Bun.sleep(110);
    expect(fits).toBe(1);
    expect(sent).toEqual([{ cols: 100, rows: 30 }]);
    resizer.now();
    expect(sent).toHaveLength(1);
  } finally { resizer.dispose(); }
});

test("hiding the terminal leaves the shell size alone and reopening fits its final size", async () => {
  let visible = true;
  let rows = 30;
  const sent: number[] = [];
  const resizer = createTerminalResizer(() => visible, () => ({ cols: 100, rows }), (size) => sent.push(size.rows));
  try {
    resizer.now();
    visible = false;
    rows = 1;
    resizer.request();
    await Bun.sleep(110);
    expect(sent).toEqual([30]);
    visible = true;
    rows = 32;
    resizer.now();
    expect(sent).toEqual([30, 32]);
    resizer.request();
    resizer.dispose();
    await Bun.sleep(110);
    expect(sent).toHaveLength(2);
  } finally { resizer.dispose(); }
});

test("a newly opened shell is not resized again when its dimensions already match", () => {
  const sent: number[] = [];
  let rows = 30;
  const resizer = createTerminalResizer(() => true, () => ({ cols: 100, rows }), (size) => sent.push(size.rows), { cols: 100, rows: 30 });
  try {
    resizer.now();
    expect(sent).toEqual([]);
    rows = 40;
    resizer.now();
    expect(sent).toEqual([40]);
  } finally { resizer.dispose(); }
});
