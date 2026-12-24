// Comparing two lists: lined up, the longest run they have in common, as
// the steps from one to the other.

export type DiffKind = "same" | "del" | "ins";

/** The most there is to compare: every item of one list with every item of the other, but for those the same at the start and the end. */
const MOST = 250_000;

/** The longest common run of two lists, as the steps from one to the other. Null if they're too long to compare (the caller shows all of one going and all of the other coming). */
export function steps(a: readonly string[], b: readonly string[]): DiffKind[] | null {
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let bottom = 0;
  while (bottom < a.length - top && bottom < b.length - top && a[a.length - 1 - bottom] === b[b.length - 1 - bottom]) bottom++;
  const n = a.length - top - bottom;
  const m = b.length - top - bottom;
  const out: DiffKind[] = new Array(top).fill("same");
  if (n * m > MOST) return null;
  // lcs[i][j]: the longest common run of a's middle from i and b's middle from j.
  const w = m + 1;
  const lcs = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = a[top + i] === b[top + j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[top + i] === b[top + j]) {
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
