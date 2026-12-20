// Where comments and notes are as the script changes. Their ends are places
// in their draft's script; when the text changes, they move with the text
// round them, as a shared document's comments do: text typed inside one is
// in it, text typed just before or just after it isn't. A note on a whole
// element stays on that element, all of it.
//
// The script is looked at here as one run of text, a line break between
// lines: a place is how many characters come before it.

import { comparePos, ordered, type Pos, type Script, type Sel } from "./script";
import { diffWords } from "./textDiff";

/** Something on part of a script: a comment on its text, or a note. */
export interface Anchored {
  from: Pos;
  to: Pos;
  /** A note on a whole element (the line `from` is in). */
  element?: boolean;
  /** A comment on a note, not on the script's text: it doesn't move with the text. */
  note?: string | null;
}

const onText = (a: Anchored) => a.note === undefined || a.note === null;

/** Where each line starts in the run of text. */
export function lineStarts(lines: Script): number[] {
  const starts = new Array<number>(lines.length);
  let n = 0;
  lines.forEach((l, i) => {
    starts[i] = n;
    n += l.text.length + 1;
  });
  return starts;
}

/** The script as one run of text. */
export const flatText = (lines: Script) => lines.map((l) => l.text).join("\n");

/** A place in the script as a count of characters before it, each line break one. */
export function flatOffset(lines: Script, p: Pos, starts = lineStarts(lines)): number {
  const line = Math.max(0, Math.min(lines.length - 1, p.line));
  return starts[line] + Math.max(0, Math.min(lines[line].text.length, p.offset));
}

/** The place `n` characters into the script (kept inside it). */
export function flatPos(lines: Script, n: number, starts = lineStarts(lines)): Pos {
  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= n) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo, offset: Math.max(0, Math.min(lines[lo].text.length, n - starts[lo])) };
}

/** The text between two places, line breaks and all. */
export function textBetween(lines: Script, from: Pos, to: Pos): string {
  if (comparePos(from, to) >= 0) return "";
  const starts = lineStarts(lines);
  return flatText(lines).slice(flatOffset(lines, from, starts), flatOffset(lines, to, starts));
}

/**
 * The part of the script a comment or note goes on, from a selection: what's
 * selected, without the start of a line it only reaches (as a triple-click
 * or Shift+↓ leaves it); or, with nothing selected, the line the caret's in.
 */
export function rangeAt(lines: Script, sel: Sel): { from: Pos; to: Pos } {
  let [from, to] = ordered(sel);
  if (to.offset === 0 && to.line > from.line) to = { line: to.line - 1, offset: lines[to.line - 1].text.length };
  if (comparePos(from, to) >= 0) return elementAt(lines, from.line);
  return { from, to };
}

/** All of a line: the element a note on it is on. */
export const elementAt = (lines: Script, line: number) => ({ from: { line, offset: 0 }, to: { line, offset: lines[line]?.text.length ?? 0 } });

/** On nothing any more: the text it was on has been deleted. */
export const isOnNothing = (a: Anchored) => onText(a) && comparePos(a.from, a.to) >= 0;

/** What an edit did: the characters from `start` to `oldEnd` before it are those from `start` to `newEnd` after. */
export interface Change {
  start: number;
  oldEnd: number;
  newEnd: number;
}

/**
 * The part of the text that differs between two versions of a script; null
 * if only elements changed. `near` is where the edit was made, if that's
 * known: a letter typed next to the same letter could otherwise be either.
 */
export function changeBetween(old: Script, next: Script, near?: number): Change | null {
  const n = Math.min(old.length, next.length);
  let top = 0;
  while (top < n && old[top].text === next[top].text) top++;
  if (top === old.length && top === next.length) return null;
  let bottom = 0;
  while (bottom < n - top && old[old.length - 1 - bottom].text === next[next.length - 1 - bottom].text) bottom++;

  const a = flatText(old);
  const b = flatText(next);
  const shortest = Math.min(a.length, b.length);
  // Lines that are the same at the top and bottom are the same text, line breaks and all: no need to look at them letter by letter.
  let start = 0;
  for (let i = 0; i < top; i++) start += old[i].text.length + 1;
  start = Math.min(start, shortest);
  while (start < shortest && a[start] === b[start]) start++;
  if (near !== undefined && near >= 0 && near < start) start = near;
  let end = 0;
  for (let i = 0; i < bottom; i++) end += old[old.length - 1 - i].text.length + 1;
  end = Math.min(end, shortest - start);
  while (end < shortest - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, oldEnd: a.length - end, newEnd: b.length - end };
}

/**
 * What an edit did to some lines and to nothing else: brackets put round
 * their text (1, a line made a parenthetical) or taken off it (-1), the text
 * in them moved along by that. Read as a run of replaced text, that would be
 * the whole of those lines, and everything on part of them would be on nothing.
 */
export interface Bracketed {
  lines: ReadonlyMap<number, 1 | -1>;
}

/** What an edit did, as things on the script move with it. */
export type Edit = Change | Bracketed;

/** The lines whose text only had brackets put round it or taken off it, from `old` to `next`; null if anything else changed. */
export function bracketed(old: Script, next: Script): Bracketed | null {
  if (old.length !== next.length) return null;
  const lines = new Map<number, 1 | -1>();
  for (let i = 0; i < old.length; i++) {
    const a = old[i].text;
    const b = next[i].text;
    if (a === b) continue;
    if (b === `(${a})`) lines.set(i, 1);
    else if (a === `(${b})`) lines.set(i, -1);
    else return null;
  }
  return lines.size ? { lines } : null;
}

/** What changed between two versions of a script (see bracketed and changeBetween); null if only elements did. */
export const editBetween = (old: Script, next: Script, near?: number): Edit | null => bracketed(old, next) ?? changeBetween(old, next, near);

/**
 * Where a place goes with a change. Inside what was replaced, a comment's
 * start (`after`) goes to the end of what took its place and its end to the
 * start: text typed in the gap where nothing was isn't in the comment. The
 * edges of what was replaced stay its edges, so text typed over the start
 * or the end of a comment is in it.
 */
export function mapOffset(n: number, c: Change, after: boolean): number {
  if (n < c.start) return n;
  if (n > c.oldEnd) return n + c.newEnd - c.oldEnd;
  if (c.oldEnd > c.start) {
    if (n === c.start) return c.start;
    if (n === c.oldEnd) return c.newEnd;
  }
  return after ? c.newEnd : c.start;
}

/** A note on an element is on all of it, its first line: from the start of the line to its end (unless it's on nothing). */
export function wholeElement<T extends Anchored>(a: T, lines: Script): T {
  if (!a.element || comparePos(a.from, a.to) >= 0) return a;
  const end = lines[a.from.line]?.text.length ?? a.from.offset;
  if (a.from.offset === 0 && a.to.line === a.from.line && a.to.offset === end) return a;
  return { ...a, from: { line: a.from.line, offset: 0 }, to: { line: a.from.line, offset: end } };
}

const samePos = (a: Pos, b: Pos) => a.line === b.line && a.offset === b.offset;

/** A place in a line moved along with the brackets put round its text or taken off it, kept inside the line. */
function bracketedPos(p: Pos, e: Bracketed, next: Script): Pos {
  const k = e.lines.get(p.line);
  return k === undefined ? p : { line: p.line, offset: Math.max(0, Math.min(next[p.line].text.length, p.offset + k)) };
}

/**
 * Comments and notes, moved with the text from `old` to `next` (see
 * mapOffset). The same array if none moved. `change`, if it's known;
 * otherwise it's found by comparing the two (`near`: where the edit was made).
 */
export function mapAnchors<T extends Anchored>(items: readonly T[], old: Script, next: Script, near?: number, change?: Edit | null): readonly T[] {
  if (items.length === 0 || old === next) return items;
  const c = change === undefined ? editBetween(old, next, near) : change;
  if (!c) return items;
  const oldStarts = lineStarts(old);
  const newStarts = lineStarts(next);
  let moved = false;
  const out = items.map((k) => {
    if (!onText(k)) return k;
    const wasOnNothing = comparePos(k.from, k.to) >= 0;
    let m: T;
    if ("lines" in c) {
      const from = bracketedPos(k.from, c, next);
      // On nothing already: it stays on nothing.
      m = wholeElement({ ...k, from, to: wasOnNothing ? from : bracketedPos(k.to, c, next) }, next);
    } else {
      const from = mapOffset(flatOffset(old, k.from, oldStarts), c, true);
      const to = Math.max(from, mapOffset(flatOffset(old, k.to, oldStarts), c, false));
      // On nothing already: it stays on nothing, wherever text is typed.
      const end = wasOnNothing ? from : to;
      m = wholeElement({ ...k, from: flatPos(next, from, newStarts), to: flatPos(next, end, newStarts) }, next);
    }
    if (samePos(m.from, k.from) && samePos(m.to, k.to)) return k;
    moved = true;
    return m;
  });
  return moved ? out : items;
}

/** Where `needle` is in `hay` nearest `near`; -1 if it isn't. */
export function nearest(hay: string, needle: string, near: number): number {
  let best = -1;
  for (let i = hay.indexOf(needle), seen = 0; i >= 0 && seen < 5000; i = hay.indexOf(needle, i + 1), seen++) {
    if (best < 0 || Math.abs(i - near) < Math.abs(best - near)) best = i;
    if (i > near) break; // further on only gets further away
  }
  return best;
}

/** How alike two texts are, word for word: 1 the same, 0 nothing in common. */
export function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const same = diffWords(a, b).reduce((n, p) => n + (p.kind === "same" ? p.text.length : 0), 0);
  return (2 * same) / (a.length + b.length);
}

/** How far from where they were to look for lines like an element's, and how alike they must be. */
const NEAR_LINES = 200;
const ALIKE = 0.6;

/**
 * Where the lines `from` to `to` of `old` are in `next`, now that they've
 * been changed a little (an element a note is on, the script having moved
 * on since): the run of as many lines most like them, nearest where they
 * were. Null if none is much like them.
 */
export function similarLines(old: Script, from: number, to: number, next: Script): { from: number; to: number } | null {
  const count = to - from + 1;
  const text = flatText(old.slice(from, to + 1));
  if (!text.trim() || count > next.length) return null;
  let best = -1;
  let score = ALIKE;
  const first = Math.max(0, from - NEAR_LINES);
  const last = Math.min(next.length - count, from + NEAR_LINES);
  for (let i = first; i <= last; i++) {
    const s = likeness(text, flatText(next.slice(i, i + count)));
    if (s > score || (s === score && best >= 0 && Math.abs(i - from) < Math.abs(best - from))) {
      best = i;
      score = s;
    }
  }
  return best < 0 ? null : { from: best, to: best + count - 1 };
}

/**
 * Comments and notes put on the same text in another version of the script
 * (an imported one, or another copy's): where that text is now, nearest
 * where it was; a note on an element that's been changed a little since, on
 * the element most like it; or, if it's gone, on nothing, near where it was.
 * The same array if the text is the same.
 */
export function reanchor<T extends Anchored>(items: readonly T[], old: Script, next: Script): readonly T[] {
  if (items.length === 0 || old === next) return items;
  const a = flatText(old);
  const b = flatText(next);
  if (a === b) return items;
  const oldStarts = lineStarts(old);
  const newStarts = lineStarts(next);
  return items.map((k) => {
    if (!onText(k)) return k;
    const s = flatOffset(old, k.from, oldStarts);
    const e = Math.max(s, flatOffset(old, k.to, oldStarts));
    const text = a.slice(s, e);
    const found = text ? nearest(b, text, s) : -1;
    if (found >= 0) return wholeElement({ ...k, from: flatPos(next, found, newStarts), to: flatPos(next, found + text.length, newStarts) }, next);
    const like = k.element && e > s ? similarLines(old, k.from.line, k.from.line, next) : null;
    if (like) return { ...k, ...elementAt(next, like.from) };
    const at = flatPos(next, Math.min(s, b.length), newStarts);
    return { ...k, from: at, to: at };
  });
}
