// The text logic behind vim-surround's ys, cs, ds and visual S. Works on a
// plain string and offsets, so it doesn't depend on the editor.

export type Change = { from: number; to: number; insert: string };

// The open and close text for a surround character. An opening bracket adds
// spaces inside, like vim-surround: "(" gives "( x )" and ")" gives "(x)".
// b, B, r and a are the vim-surround names for (), {}, [] and <>.
export function pairFor(char: string): { open: string; close: string } {
  const pairs: Record<string, [string, string, boolean]> = {
    "(": ["(", ")", true],
    ")": ["(", ")", false],
    b: ["(", ")", false],
    "{": ["{", "}", true],
    "}": ["{", "}", false],
    B: ["{", "}", false],
    "[": ["[", "]", true],
    "]": ["[", "]", false],
    r: ["[", "]", false],
    "<": ["<", ">", false],
    ">": ["<", ">", false],
    a: ["<", ">", false],
  };
  const pair = pairs[char];
  if (!pair) return { open: char, close: char };
  const [open, close, spaced] = pair;
  return spaced ? { open: `${open} `, close: ` ${close}` } : { open, close };
}

// Finds the pair of `char` around `pos`. Returns the offsets of the open and
// close characters, or null. Brackets can span lines and nest. Quotes and
// other characters must be on the cursor's line, like in vim-surround.
export function findSurround(text: string, pos: number, char: string): { left: number; right: number } | null {
  const { open, close } = pairFor(char);
  const o = open.trim();
  const c = close.trim();
  return o === c ? findQuotes(text, pos, o) : findBrackets(text, pos, o, c);
}

function findBrackets(text: string, pos: number, o: string, c: string) {
  let left = -1;
  let depth = 0;
  // On the closing bracket itself, the pair it closes is the one we want.
  for (let i = text[pos] === c ? pos - 1 : pos; i >= 0; i--) {
    if (text[i] === c) depth++;
    else if (text[i] === o) {
      if (depth === 0) {
        left = i;
        break;
      }
      depth--;
    }
  }
  if (left < 0) return null;
  depth = 0;
  for (let j = left + 1; j < text.length; j++) {
    if (text[j] === o) depth++;
    else if (text[j] === c) {
      if (depth === 0) return { left, right: j };
      depth--;
    }
  }
  return null;
}

function findQuotes(text: string, pos: number, q: string) {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  const newline = text.indexOf("\n", pos);
  const lineEnd = newline < 0 ? text.length : newline;
  const line = text.slice(lineStart, lineEnd);
  const col = pos - lineStart;
  let left: number;
  let right: number;
  if (line[col] === q) {
    // On a quote: count the quotes before it to know if it opens or closes.
    const before = line.slice(0, col).split(q).length - 1;
    if (before % 2 === 0) {
      left = col;
      right = line.indexOf(q, col + 1);
    } else {
      left = line.lastIndexOf(q, col - 1);
      right = col;
    }
  } else {
    left = col === 0 ? -1 : line.lastIndexOf(q, col - 1);
    right = line.indexOf(q, col + 1);
  }
  if (left < 0 || right < 0) return null;
  return { left: lineStart + left, right: lineStart + right };
}

// How many spaces sit just inside the pair, for ds( and cs( which remove them.
function innerSpaces(text: string, left: number, right: number) {
  let l = 0;
  while (left + 1 + l < right && text[left + 1 + l] === " ") l++;
  let r = 0;
  while (right - 1 - r > left + l && text[right - 1 - r] === " ") r++;
  return { l, r };
}

// ds: removes the pair of `char` around `pos`. With an opening bracket it
// also removes the spaces just inside.
export function deleteSurround(text: string, pos: number, char: string): Change[] | null {
  return changeSurround(text, pos, char, null);
}

// cs: swaps the pair of `from` around `pos` for the pair of `to`.
// `to` null removes the pair.
export function changeSurround(text: string, pos: number, from: string, to: string | null): Change[] | null {
  const found = findSurround(text, pos, from);
  if (!found) return null;
  const { left, right } = found;
  const trim = pairFor(from).open.length > 1; // an opening bracket like "("
  const { l, r } = trim ? innerSpaces(text, left, right) : { l: 0, r: 0 };
  const pair = to === null ? { open: "", close: "" } : pairFor(to);
  return [
    { from: left, to: left + 1 + l, insert: pair.open },
    { from: right - r, to: right + 1, insert: pair.close },
  ];
}

// ys and visual S: wraps the text from `from` to `to` in the pair of `char`.
export function wrap(from: number, to: number, char: string): Change[] {
  const { open, close } = pairFor(char);
  return [
    { from, to: from, insert: open },
    { from: to, to, insert: close },
  ];
}
