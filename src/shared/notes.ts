// One entry in a notes folder. Folders have children, files don't.
export type NoteEntry = { name: string; path: string; children?: NoteEntry[] };
