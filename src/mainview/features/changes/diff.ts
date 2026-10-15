import type { DiffLine } from "../../../shared/files";

export type SplitDiffRow = { left?: DiffLine; right?: DiffLine };

// Pair each contiguous change block by position, padding the shorter side.
export function splitDiffLines(lines: DiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let left: DiffLine[] = [];
  let right: DiffLine[] = [];
  function flush() {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      rows.push({ left: left[i], right: right[i] });
    }
    left = [];
    right = [];
  }
  for (const line of lines) {
    if (line.kind === "ctx") {
      flush();
      rows.push({ left: line, right: line });
    } else if (line.kind === "del") left.push(line);
    else right.push(line);
  }
  flush();
  return rows;
}
