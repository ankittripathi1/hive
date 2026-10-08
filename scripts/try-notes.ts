import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createNote, listNotes, readNote, writeNote } from "../src/bun/notes";

// Runs a live check of the notes helpers on a throwaway notes folder.
async function main() {
  const root = await mkdtemp(join(tmpdir(), "hive-notes-"));
  try {
    // Nested notes, plus files that must not show up in the tree.
    await writeNote(root, "dsa/arrays.md", "Arrays");
    await writeNote(root, "dsa/deep/queues.md", "Queues");
    await writeNote(root, "readme.md", "Hello notes");
    await writeNote(root, ".hidden/secret.md", "hidden");
    await writeFile(join(root, "todo.txt"), "not a note");
    await mkdir(join(root, "empty"));

    const expected = [
      {
        name: "dsa",
        path: "dsa",
        children: [
          { name: "deep", path: "dsa/deep", children: [{ name: "queues.md", path: "dsa/deep/queues.md" }] },
          { name: "arrays.md", path: "dsa/arrays.md" },
        ],
      },
      { name: "readme.md", path: "readme.md" },
    ];
    const tree = await listNotes(root);
    if (JSON.stringify(tree) !== JSON.stringify(expected)) {
      throw new Error(`Tree does not match:\n${JSON.stringify(tree)}`);
    }
    console.log("PASS list", JSON.stringify(tree));

    const read = await readNote(root, "dsa/arrays.md");
    if (read !== "Arrays") throw new Error("Read did not return the note text");
    console.log("PASS read", read);

    await writeNote(root, "readme.md", "Hello again");
    const reread = await readNote(root, "readme.md");
    if (reread !== "Hello again") throw new Error("Write did not change the note");
    console.log("PASS write", reread);

    const created = await createNote(root, "dsa/arrays");
    if (created !== "dsa/arrays 2.md") throw new Error(`Expected a numbered name, got ${created}`);
    if ((await readNote(root, created)) !== "") throw new Error("Created note is not empty");
    const fresh = await createNote(root, "plans/todo");
    if (fresh !== "plans/todo.md") throw new Error(`Expected .md to be added, got ${fresh}`);
    console.log("PASS create", created, fresh);

    const missing = await listNotes(join(root, "no-such-folder"));
    if (missing.length !== 0) throw new Error("A missing notes folder should list as empty");
    console.log("PASS missing folder lists empty");

    await expectRefusal(() => readNote(root, "../outside.md"), "read ../outside.md");
    await expectRefusal(() => writeNote(root, "dsa/../../escape.md", "no"), "write dsa/../../escape.md");
    await expectRefusal(() => createNote(root, "../outside"), "create ../outside");
    await expectRefusal(() => readNote(root, "todo.txt"), "read todo.txt");
    await expectRefusal(() => writeNote(root, "a.txt", "no"), "write a.txt");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

// Runs one call that must throw, and fails the check when it does not.
async function expectRefusal(run: () => Promise<unknown>, label: string) {
  try {
    await run();
  } catch {
    console.log("PASS refused", label);
    return;
  }
  throw new Error(`Expected a refusal: ${label}`);
}

await main();
