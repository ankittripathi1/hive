export type DiffLine = { kind: "add" | "del" | "ctx"; text: string; oldNo?: number; newNo?: number };
export type DiffHunk = { header: string; lines: DiffLine[] };
export type FileDiff = {
  path: string; // Relative to the project folder.
  oldPath?: string; // Set for renames.
  status: "added" | "modified" | "deleted" | "renamed";
  binary: boolean;
  hunks: DiffHunk[];
};
export type FileContent = { path: string; content: string; tooBig: boolean; binary: boolean };
