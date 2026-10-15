// Dictation text rules, copied from iType: drop filler words, voice commands
// ("new line", "new paragraph", "scratch that"), and spoken emails and URLs
// ("john at the rate gmail dot com" becomes john@gmail.com). Plus where the
// dictated text goes in the composer while the user talks.

const TLD = "com|in|org|net|io|dev|co|ai|app|edu|gov|me|xyz|info|tech|us|uk";
const WORD = "[\\p{L}\\p{N}-]+";
const USER = "[\\p{L}\\p{N}][\\p{L}\\p{N}._+-]*";
const WORDS = `((?:${WORD}[,.]?\\s+){0,3}?${WORD})`; // one to four words, for a spoken domain
const AT = "(?:at the rate(?: of)?|at)";

const rule = (source: string) => new RegExp(source, "giu");
const FILLERS = rule("(?<![\\p{L}\\p{N}-])(?:mm-hmm|um+|uh+|uhm+|umm+|hmm+|erm+|mm+)(?![\\p{L}\\p{N}-])[,.]?\\s*");
const NEW_PARAGRAPH = rule("[,.]?\\s*(?<!\\ba\\s)(?<!\\bthe\\s)(?<!\\banother\\s)(?<!\\bevery\\s)\\bnew paragraph\\b[,.]?\\s*");
const NEW_LINE = rule("[,.]?\\s*(?<!\\ba\\s)(?<!\\bthe\\s)(?<!\\banother\\s)(?<!\\bevery\\s)\\bnew line\\b(?!\\s+of\\b)[,.]?\\s*");
const SCRATCH = rule("\\bscratch that[.,!?]?\\s*");

// Joins the words of a spoken domain: "open ai" -> "openai", "co dot in" -> "co.in".
const joinWords = (words: string) => words.replace(/[,.]?\s+dot\s+/giu, ".").replace(/[,.]?\s+/gu, "");

// Spoken emails and URLs, in the order they run.
const ADDRESS_RULES: [RegExp, (...m: string[]) => string][] = [
  [rule(`\\bwww[,.]?\\s+dot\\s+${WORDS}[,.]?\\s+dot\\s+(${TLD})\\b`), (_, words, tld) => `www.${joinWords(words)}.${tld}`],
  [
    rule(`\\b(${USER})[,.]?\\s+${AT}\\s+${WORDS}[,.]?\\s+dot\\s+(${TLD})\\b((?:[,.]?\\s+dot\\s+[a-z]{2,4}\\b)*)`),
    (_, user, words, tld, more) => `${user}@${joinWords(words)}.${tld}${joinWords(more)}`,
  ],
  [rule(`\\b(${WORD})[,.]?\\s+dot\\s+(${TLD})\\b`), (_, name, tld) => `${name}.${tld}`],
  [rule(`\\b(${WORD})[,.]?\\s+dot\\s+(${WORD}\\.(?:${TLD}))\\b`), (_, name, domain) => `${name}.${domain}`],
  [rule(`\\b(${USER})[,.]?\\s+${AT}\\s+(${WORD}(?:\\.${WORD})*\\.(?:${TLD}))\\b`), (_, user, domain) => `${user}@${domain}`],
  [
    rule(`\\b(${USER})[,.]?\\s+at the rate(?: of)?\\s+${WORDS}[,.]?\\s+(${TLD})\\b`),
    (_, user, words, tld) => `${user}@${joinWords(words)}.${tld}`,
  ],
  [rule(`(\\.(?:${TLD}))\\s+slash\\s+(${WORD})`), (_, tld, path) => `${tld}/${path}`],
];

// Removes the last sentence: back to the previous ". ", "! ", "? " or line break.
function dropLastSentence(text: string): string {
  const body = text.replace(/[\s.,!?]+$/u, "");
  const ends = [...body.matchAll(/[.!?](?=\s)|\n/gu)];
  const cut = ends.length ? ends[ends.length - 1].index! + 1 : 0;
  return body.slice(0, cut).replace(/[ \t]+$/u, "") + (cut ? " " : "");
}

// Applies the rules to final dictated text. Volatile text never goes through
// here, so the rules don't fight with words that may still change.
export function cleanDictation(text: string, options: { removeFillers: boolean }): string {
  const startsUpper = /^\s*\p{Lu}/u.test(text);
  let out = text
    .split(SCRATCH)
    .reduce((kept, next, i) => {
      if (i === 0) return next;
      const rest = dropLastSentence(kept);
      // What follows starts a sentence when everything before it was dropped
      // or ends with a sentence end.
      return rest + (/^$|[.!?\n]\s*$/u.test(rest) ? next.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : next);
    });
  if (options.removeFillers) out = out.replace(FILLERS, "");
  out = out.replace(NEW_PARAGRAPH, "\n\n").replace(NEW_LINE, "\n");
  for (const [pattern, replace] of ADDRESS_RULES) out = out.replace(pattern, replace as never);
  out = out
    .replace(/[ \t]+([,.!?;:])/gu, "$1") // no space before punctuation
    .replace(/[ \t]{2,}/gu, " ")
    .replace(/[ \t]*\n[ \t]*/gu, "\n")
    .replace(/^[ \t,.]+/u, "")
    .replace(/\n(\p{Ll})/gu, (_, c: string) => `\n${c.toUpperCase()}`); // a new line starts a sentence
  if (startsUpper) out = out.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  return out;
}

// Where the current dictation sits in the composer text. `consumed` is how
// much of the dictation's final text went into earlier regions, before the
// user typed and moved the dictation to a new spot.
export type DictationRegion = { start: number; length: number; consumed: number };

// Writes the dictation into the composer text, in place of the region's old
// text. Adds spaces so the words don't stick to the text around them. Returns
// the new text and region, and where the volatile (grey) part starts and ends.
export function placeDictation(
  text: string,
  region: DictationRegion,
  speech: { final: string; volatile: string },
  options: { removeFillers: boolean; finished?: boolean; addSpace?: boolean },
) {
  const before = text.slice(0, region.start);
  const after = text.slice(region.start + region.length);
  const spoken = cleanDictation(speech.final.slice(region.consumed), options).trimStart();
  const volatile = speech.volatile.trim();
  const gap = spoken && volatile && !/\s$/u.test(spoken) ? " " : "";
  let piece = spoken + gap + volatile;
  const lead = piece && before && !/\s$/u.test(before) && !/^[,.!?;:]/u.test(piece) ? " " : "";
  const wantsSpace = after ? !/^\s/u.test(after) : !!options.finished && !!options.addSpace;
  const trail = piece && !/\s$/u.test(piece) && wantsSpace ? " " : "";
  piece = lead + piece + trail;
  const volatileFrom = region.start + piece.length - trail.length - volatile.length;
  return {
    text: before + piece + after,
    region: { ...region, length: piece.length },
    volatile: { from: volatileFrom, to: volatileFrom + volatile.length },
  };
}

// The user typed while dictating. Takes their new text, removes the volatile
// words (they come back as final text later), and starts a new region at the
// caret, so the next words go where the user is now.
export function moveDictation(
  oldText: string,
  newText: string,
  caret: number,
  volatile: { from: number; to: number },
  finalLength: number,
): { text: string; caret: number; region: DictationRegion } {
  let text = newText;
  const length = volatile.to - volatile.from;
  if (length > 0) {
    let prefix = 0;
    while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < oldText.length - prefix &&
      suffix < newText.length - prefix &&
      oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
    ) suffix++;
    const delta = newText.length - oldText.length;
    // The edit is before the volatile words (they shifted) or after them (they stayed).
    const from = oldText.length - suffix <= volatile.from
      ? volatile.from + delta
      : prefix >= volatile.to ? volatile.from : -1;
    if (from >= 0 && newText.slice(from, from + length) === oldText.slice(volatile.from, volatile.to)) {
      text = newText.slice(0, from) + newText.slice(from + length);
      if (caret > from) caret = Math.max(from, caret - length);
    }
  }
  return { text, caret, region: { start: caret, length: 0, consumed: finalLength } };
}
