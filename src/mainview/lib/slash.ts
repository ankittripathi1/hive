// A "/word" in the composer text: where it starts and ends, and what is typed
// between the "/" and the cursor.
export type SlashToken = { start: number; end: number; query: string };

// Finds the slash command word under the cursor. The word starts at the
// beginning of the text or after whitespace. Paths like "/src/app" and
// links like "http://x" are not commands, so they return null.
export function slashTokenAt(text: string, cursor: number): SlashToken | null {
  let start = Math.max(0, Math.min(cursor, text.length));
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  if (text[start] !== "/") return null;
  let end = start + 1;
  while (end < text.length && !/\s/.test(text[end])) end++;
  if (/[/\\]/.test(text.slice(start + 1, end))) return null;
  return { start, end, query: text.slice(start + 1, cursor) };
}

// Puts "/name " in place of the token. Returns the new text and the cursor
// position just after the inserted space.
export function replaceSlashToken(text: string, token: SlashToken, name: string) {
  const rest = text.slice(token.end).replace(/^ /, "");
  const inserted = `/${name} `;
  return { text: text.slice(0, token.start) + inserted + rest, cursor: token.start + inserted.length };
}

// Puts "/" at the cursor, with a space before it when the cursor sits right
// after a word. Returns the new text and the cursor after the "/".
export function insertSlash(text: string, cursor: number) {
  const before = text.slice(0, cursor);
  const slash = before && !/\s$/.test(before) ? " /" : "/";
  return { text: before + slash + text.slice(cursor), cursor: cursor + slash.length };
}
