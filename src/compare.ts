// Comparing two drafts as a screenwriter does: scene by scene, not line by
// line. Each draft is cut into its scenes (a scene heading and what follows
// it); the scenes of one are matched with those of the other, even if they
// were moved, renamed or rewritten; and each pair is the same, rewritten,
// or moved. Scenes only in the newer draft are new; those only in the older
// were cut. In a scene that was rewritten, its elements (a line of action,
// a speech's lines) are lined up, the changed ones marked as a revised
// page's are, with an asterisk in the margin. Nothing is compared word by
// word. See SCOPE.md, "Comparing drafts".

import { printed, type Script, type ScriptLine } from "./script";
import { steps } from "./textDiff";

/** A scene of a draft (or what comes before its first scene heading). */
export interface Section {
  /** Its scene number in its draft: 1 for the first scene; 0 for what comes before the first scene heading. */
  number: number;
  /** Its scene heading, as typed ("" before the first). */
  heading: string;
  /** Its lines, without blank ones. */
  lines: readonly ScriptLine[];
}

/** A draft cut into its scenes: each from a scene heading to the next. What comes before the first heading, if anything, is a section of its own. */
export function sections(lines: Script): Section[] {
  const out: Section[] = [];
  let current: Section | null = null;
  let n = 0;
  for (const l of lines) {
    if (l.type === "scene") {
      current = { number: ++n, heading: l.text, lines: [] };
      out.push(current);
    } else if (!current) {
      current = { number: 0, heading: "", lines: [] };
      out.push(current);
    }
    if (l.text.trim()) (current.lines as ScriptLine[]).push(l);
  }
  return out.filter((s) => s.number > 0 || s.lines.length > 0);
}

/** How a line of one draft stands with a line of the other, in a scene both have. */
export type LineKind = "same" | "changed" | "added" | "removed";

/** A row of a scene compared: a line of the older draft's scene beside a line of the newer's (either can be missing). */
export interface LineRow {
  kind: LineKind;
  old: number | null;
  new: number | null;
}

/** How a scene of one draft stands with the other. */
export type SceneKind = "same" | "changed" | "added" | "removed";

/** A row of the comparison: a scene of the older draft beside the same scene in the newer. */
export interface SceneRow {
  kind: SceneKind;
  /** Both have it, but it's somewhere else in the newer draft. */
  moved: boolean;
  old: Section | null;
  new: Section | null;
  /** Its lines lined up (none for a scene that's the same). */
  lines: LineRow[];
}

/** A line as it reads: its element, and its words as they print (capitals, brackets, and how they're marked), however they're spaced. */
function lineKey(l: ScriptLine): string {
  const { text, style } = printed(l);
  const words = [...text.matchAll(/\S+/g)].map((m) => `${m[0]} ${style.slice(m.index, m.index + m[0].length)}`);
  return `${l.type}\u0001${words.join(" ")}`;
}

/** Its scene heading, however it's spaced and in capitals or not. */
const headingOf = (s: Section) => s.heading.trim().replace(/\s+/g, " ").toLowerCase();

const sectionKey = (s: Section) => `${s.number === 0 ? "" : "scene"}\u0002${headingOf(s)}\u0002${s.lines.map(lineKey).join("\u0002")}`;

/** The words of a scene, each with how many times it's there. */
function wordCounts(s: Section): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of s.lines) for (const w of l.text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? []) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

/** How alike two scenes' words are, whatever their order: 1 the same words, 0 none in common. */
function likeness(a: Map<string, number>, b: Map<string, number>): number {
  let size = 0;
  let common = 0;
  for (const n of a.values()) size += n;
  for (const [w, n] of b) {
    size += n;
    common += Math.min(n, a.get(w) ?? 0);
  }
  return size ? (2 * common) / size : 1;
}

/** The longest run of increasing numbers in a list, as the places in the list they're at. */
function increasing(xs: readonly number[]): Set<number> {
  const tails: number[] = [];
  const prev = new Array<number>(xs.length).fill(-1);
  for (let i = 0; i < xs.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[tails[mid]] < xs[i]) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  const out = new Set<number>();
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = prev[k]) out.add(k);
  return out;
}

/** A scene's lines in two drafts, lined up: lines that stay; lines changed, side by side; lines only in one. */
export function lineRows(a: readonly ScriptLine[], b: readonly ScriptLine[]): LineRow[] {
  const s = steps(a.map(lineKey), b.map(lineKey)) ?? [...a.map(() => "del" as const), ...b.map(() => "ins" as const)];
  const rows: LineRow[] = [];
  let i = 0;
  let j = 0;
  let k = 0;
  while (k < s.length) {
    if (s[k] === "same") {
      rows.push({ kind: "same", old: i++, new: j++ });
      k++;
      continue;
    }
    // A passage rewritten: what was there beside what's there now, in order.
    const gone: number[] = [];
    const come: number[] = [];
    while (k < s.length && s[k] !== "same") {
      if (s[k] === "del") gone.push(i++);
      else come.push(j++);
      k++;
    }
    for (let p = 0; p < Math.max(gone.length, come.length); p++) {
      const o = gone[p] ?? null;
      const n = come[p] ?? null;
      rows.push({ kind: o === null ? "added" : n === null ? "removed" : "changed", old: o, new: n });
    }
  }
  return rows;
}

/** How alike two scenes must be to be the same scene, rewritten; less, if they have the same heading. */
const ALIKE = 0.4;
const ALIKE_SAME_HEADING = 0.15;

/**
 * Two drafts compared, scene by scene, in the newer draft's order: each of
 * its scenes beside the same scene in the older draft (or none: it's new);
 * each scene cut from the older draft where it was.
 */
export function compareDrafts(older: Script, newer: Script): SceneRow[] {
  const A = sections(older);
  const B = sections(newer);
  const match = new Array<number>(B.length).fill(-1); // B's scene → A's
  const taken = new Set<number>();

  // The same scene, word for word: first come, first matched.
  const exact = new Map<string, number[]>();
  A.forEach((s, i) => {
    const k = sectionKey(s);
    exact.set(k, [...(exact.get(k) ?? []), i]);
  });
  B.forEach((s, j) => {
    const list = exact.get(sectionKey(s));
    const i = list?.shift();
    if (i !== undefined) {
      match[j] = i;
      taken.add(i);
    }
  });

  // The rest: the most alike pairs first, preferring the same heading and the same place.
  const words = { a: A.map(wordCounts), b: B.map(wordCounts) };
  const pairs: { i: number; j: number; score: number }[] = [];
  A.forEach((a, i) => {
    if (taken.has(i)) return;
    B.forEach((b, j) => {
      if (match[j] >= 0 || (a.number === 0) !== (b.number === 0)) return;
      const like = likeness(words.a[i], words.b[j]);
      const sameHeading = a.number > 0 && headingOf(a) !== "" && headingOf(a) === headingOf(b);
      if (like < (sameHeading ? ALIKE_SAME_HEADING : ALIKE)) return;
      const far = Math.abs(i / Math.max(1, A.length) - j / Math.max(1, B.length));
      pairs.push({ i, j, score: like + (sameHeading ? 0.25 : 0) - 0.15 * far });
    });
  });
  pairs.sort((x, y) => y.score - x.score || x.j - y.j);
  for (const p of pairs) {
    if (match[p.j] >= 0 || taken.has(p.i)) continue;
    match[p.j] = p.i;
    taken.add(p.i);
  }

  // Scenes matched out of order were moved: all but the longest run still in order.
  const matched = B.map((_, j) => j).filter((j) => match[j] >= 0);
  const inOrder = increasing(matched.map((j) => match[j]));
  const moved = new Set(matched.filter((_, k) => !inOrder.has(k)));

  const rows: SceneRow[] = [];
  let next = 0; // the first scene of the older draft not yet placed
  const cut = (upTo: number) => {
    for (; next < upTo; next++) if (!taken.has(next)) rows.push({ kind: "removed", moved: false, old: A[next], new: null, lines: [] });
  };
  // Where each scene of the newer draft is, in the older: the next one still in order, at or after it. Scenes cut there come before new ones here.
  const anchor = new Array<number>(B.length + 1).fill(A.length);
  for (let j = B.length - 1; j >= 0; j--) anchor[j] = match[j] >= 0 && !moved.has(j) ? match[j] : anchor[j + 1];
  B.forEach((b, j) => {
    const i = match[j];
    if (i < 0) {
      cut(anchor[j]);
      rows.push({ kind: "added", moved: false, old: null, new: b, lines: [] });
      return;
    }
    if (!moved.has(j)) {
      cut(i);
      next = Math.max(next, i + 1);
    }
    const a = A[i];
    const same = sectionKey(a) === sectionKey(b);
    rows.push({ kind: same ? "same" : "changed", moved: moved.has(j), old: a, new: b, lines: same ? [] : lineRows(a.lines, b.lines) });
  });
  cut(A.length);
  return rows;
}

/** How many scenes were rewritten, are new, were cut, were moved, and are the same. */
export function tally(rows: readonly SceneRow[]) {
  return {
    changed: rows.filter((r) => r.kind === "changed").length,
    added: rows.filter((r) => r.kind === "added").length,
    removed: rows.filter((r) => r.kind === "removed").length,
    moved: rows.filter((r) => r.moved).length,
    same: rows.filter((r) => r.kind === "same" && !r.moved).length,
  };
}
