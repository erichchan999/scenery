import { describe, expect, it } from "vitest";
import { steps } from "./textDiff";

describe("steps", () => {
  /** What the steps keep, checking they walk both lists to their ends. */
  const kept = (a: string[], b: string[]) => {
    const s = steps(a, b, (x, y) => x === y)!;
    let i = 0;
    let j = 0;
    const out: string[] = [];
    for (const k of s) {
      if (k === "same") {
        expect(a[i]).toBe(b[j]);
        out.push(a[i]);
        i++;
        j++;
      } else if (k === "del") i++;
      else j++;
    }
    expect([i, j]).toEqual([a.length, b.length]);
    return out;
  };

  it("lines up two lists: what stays, what goes, what comes in", () => {
    expect(kept(["a", "b", "c"], ["a", "x", "c", "d"])).toEqual(["a", "c"]);
    expect(kept(["a", "b", "c", "d"], ["b", "d", "e"])).toEqual(["b", "d"]);
    expect(steps([], ["a"], (x, y) => x === y)).toEqual(["ins"]);
  });

  it("gives up on lists too long to compare", () => {
    const many = (s: string) => Array.from({ length: 600 }, (_, i) => `${s} ${i}`);
    expect(steps(many("a"), many("b"), (x, y) => x === y, 250_000)).toBeNull();
  });
});
