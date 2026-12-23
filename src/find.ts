// Finding text in the script (Ctrl+F on the Script tab): where it is, and
// which of the places it's found comes first from the caret. See SCOPE.md,
// "Finding text".

import { comparePos, type Pos, type Script } from "./script";

/** A place the text was found: a line, and where it starts and ends in that line's text. */
export interface Found {
  line: number;
  from: number;
  to: number;
}

/**
 * Some text in lower case, the same length as it was, so the places in one
 * are the places in the other: a character whose lower case is longer (İ)
 * is kept as it is.
 */
function lower(t: string): string {
  const l = t.toLowerCase();
  return l.length === t.length ? l : Array.from(t, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join("");
}

/** Every place the text is in the script, in order, capitals or not (inside a line: a line break isn't text). */
export function findIn(lines: Script, query: string): Found[] {
  const q = lower(query);
  if (!q) return [];
  const out: Found[] = [];
  lines.forEach((l, line) => {
    const t = lower(l.text);
    for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + q.length)) out.push({ line, from: at, to: at + q.length });
  });
  return out;
}

/** The first place found at or after `p` (going round to the first, past the last); -1 if there are none. */
export function firstFrom(found: readonly Found[], p: Pos | null): number {
  if (found.length === 0) return -1;
  if (!p) return 0;
  const i = found.findIndex((f) => comparePos({ line: f.line, offset: f.from }, p) >= 0);
  return i < 0 ? 0 : i;
}
