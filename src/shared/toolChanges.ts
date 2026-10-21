import { z } from "zod";

export type ToolChange = { path: string; diff: string };
const patch = z.array(z.object({ path: z.string(), diff: z.string() }));
const edit = z.object({ old_string: z.string(), new_string: z.string() });
const single = edit.extend({ file_path: z.string() });
const multi = z.object({ file_path: z.string(), edits: z.array(edit) });

function editDiff(old: string, next: string) {
  return [old ? old.replace(/^/gm, "-") : "", next ? next.replace(/^/gm, "+") : ""].filter(Boolean).join("\n");
}

// Tool inputs and pending approvals share this preview; no patch is applied here.
export function toolChanges(name: string, input: unknown): ToolChange[] {
  if (name === "apply_patch") {
    const value = input && typeof input === "object" && "changes" in input ? input.changes : input;
    const parsed = patch.safeParse(value);
    return parsed.success ? parsed.data : [];
  }
  if (name === "Edit") {
    const parsed = single.safeParse(input);
    return parsed.success ? [{ path: parsed.data.file_path, diff: editDiff(parsed.data.old_string, parsed.data.new_string) }] : [];
  }
  if (name === "MultiEdit") {
    const parsed = multi.safeParse(input);
    return parsed.success ? [{ path: parsed.data.file_path, diff: parsed.data.edits.map((e) => editDiff(e.old_string, e.new_string)).join("\n\n") }] : [];
  }
  return [];
}
