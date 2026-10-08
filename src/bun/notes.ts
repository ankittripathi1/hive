import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { NoteEntry } from "../shared/notes";

// Returns the absolute path of `path` inside the notes folder. Throws when
// the path resolves outside the folder, so `..` tricks are refused.
function insideRoot(root: string, path: string): string {
  const rootDir = resolve(root);
  const file = resolve(rootDir, path);
  if (file !== rootDir && !file.startsWith(rootDir + sep)) {
    throw new Error(`Path escapes the notes folder: ${path}`);
  }
  return file;
}

// Returns the absolute path of one note file. Throws when the path escapes
// the notes folder or does not end in .md. Used by readNote and writeNote.
function noteFile(root: string, path: string): string {
  const file = insideRoot(root, path);
  if (!file.endsWith(".md")) throw new Error(`Not a markdown file: ${path}`);
  return file;
}

// True when the path exists on disk. Used to find a free name for a new note.
async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

// Lists the tree of notes in one root folder. Folders come first, then files,
// both sorted by name. Hidden entries and folders without notes are skipped.
export async function listNotes(root: string): Promise<NoteEntry[]> {
  try {
    return await listDir(resolve(root), "");
  } catch (error) {
    // A notes folder that does not exist yet looks the same as an empty one.
    if ((error as { code?: string }).code === "ENOENT") return [];
    throw error;
  }
}

// Builds the tree for one folder. `prefix` is the folder path relative to the
// notes root, empty at the top. Returns nothing when the folder holds no notes.
async function listDir(dir: string, prefix: string): Promise<NoteEntry[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const folders: NoteEntry[] = [];
  const files: NoteEntry[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const children = await listDir(join(dir, entry.name), path);
      if (children.length > 0) folders.push({ name: entry.name, path, children });
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push({ name: entry.name, path });
    }
  }
  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return [...folders, ...files];
}

// Reads one note. Only .md files inside the notes folder can be read.
export async function readNote(root: string, path: string): Promise<string> {
  return readFile(noteFile(root, path), "utf8");
}

// Writes one note and creates its parent folders when needed.
export async function writeNote(root: string, path: string, content: string): Promise<void> {
  const file = noteFile(root, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
}

// Creates an empty note and returns its final path, relative to the root.
// Adds .md when missing, and " 2", " 3"... when the name is already taken.
export async function createNote(root: string, path: string): Promise<string> {
  const file = insideRoot(root, path);
  const withMd = file.endsWith(".md") ? file : `${file}.md`;
  let free = withMd;
  for (let n = 2; await fileExists(free); n++) free = `${withMd.slice(0, -3)} ${n}.md`;
  const created = relative(resolve(root), free);
  await writeNote(root, created, "");
  return created;
}
