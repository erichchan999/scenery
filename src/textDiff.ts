// Comparing: two lists lined up (the longest run they have in common, as
// the steps from one to the other), and two texts word by word.

export type DiffKind = "same" | "del" | "ins";

export interface DiffPart {
  kind: DiffKind;
  text: string;
}

/** The longest common run of two lists, as the steps from one to the other. Null if they're too long to compare (the caller shows all of one going and all of the other coming). */
export function steps<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean, limit = 2_500_000): DiffKind[] | null {
  let top = 0;
  while (top < a.length && top < b.length && same(a[top], b[top])) top++;
  let bottom = 0;
  while (bottom < a.length - top && bottom < b.length - top && same(a[a.length - 1 - bottom], b[b.length - 1 - bottom])) bottom++;
  const n = a.length - top - bottom;
  const m = b.length - top - bottom;
  const out: DiffKind[] = new Array(top).fill("same");
  if (n * m > limit) return null;
  // lcs[i][j]: the longest common run of a's middle from i and b's middle from j.
  const w = m + 1;
  const lcs = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = same(a[top + i], b[top + j]) ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && same(a[top + i], b[top + j])) {
      out.push("same");
      i++;
      j++;
    } else if (j < m && (i === n || lcs[i * w + j + 1] >= lcs[(i + 1) * w + j])) {
      out.push("ins");
      j++;
    } else {
      out.push("del");
      i++;
    }
  }
  for (let k = 0; k < bottom; k++) out.push("same");
  return out;
}

/** Words, the spaces between them and punctuation, each a piece of its own. */
const words = (text: string) => text.match(/\s+|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}]/gu) ?? [];

/** What changed in a line's text, word by word. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  const s = steps(a, b, (x, y) => x === y, 1_000_000);
  const parts: DiffPart[] = [];
  const add = (kind: DiffKind, text: string) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) parts.push({ kind, text });
  };
  if (!s) {
    add("del", before);
    add("ins", after);
    return parts;
  }
  let i = 0;
  let j = 0;
  for (const k of s) {
    if (k === "same") {
      add("same", a[i++]);
      j++;
    } else if (k === "del") add("del", a[i++]);
    else add("ins", b[j++]);
  }
  // Show a word that changed as the old one, then the new: not their letters interleaved with the spaces kept between.
  return tidy(parts);
}

/** Runs of taken-out and put-in pieces with only spaces between them become one taken-out run and one put-in run. */
function tidy(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = [];
  let i = 0;
  while (i < parts.length) {
    if (parts[i].kind === "same") {
      out.push(parts[i++]);
      continue;
    }
    let del = "";
    let ins = "";
    let j = i;
    // Take in changed pieces, and spaces kept between two of them.
    while (j < parts.length) {
      const p = parts[j];
      if (p.kind === "del") del += p.text;
      else if (p.kind === "ins") ins += p.text;
      else if (/^\s+$/.test(p.text) && j + 1 < parts.length && parts[j + 1].kind !== "same") {
        del += p.text;
        ins += p.text;
      } else break;
      j++;
    }
    if (del) out.push({ kind: "del", text: del });
    if (ins) out.push({ kind: "ins", text: ins });
    i = j;
  }
  return out;
}
