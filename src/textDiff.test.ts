import { describe, expect, it } from "vitest";
import { diffWords, steps } from "./textDiff";

describe("diffWords", () => {
  it("shows a word changed as the old one taken out, then the new one put in", () => {
    expect(diffWords("Rain on the windows.", "Rain streaks the windows.")).toEqual([
      { kind: "same", text: "Rain " },
      { kind: "del", text: "on" },
      { kind: "ins", text: "streaks" },
      { kind: "same", text: " the windows." },
    ]);
  });

  it("keeps words changed side by side together, not interleaved with the spaces between them", () => {
    expect(diffWords("counts coins at the counter.", "stacks quarters on the counter.")).toEqual([
      { kind: "del", text: "counts coins at" },
      { kind: "ins", text: "stacks quarters on" },
      { kind: "same", text: " the counter." },
    ]);
  });

  it("shows text only added, or only taken out", () => {
    expect(diffWords("Then I go.", "Then I go. Maybe two.")).toEqual([
      { kind: "same", text: "Then I go." },
      { kind: "ins", text: " Maybe two." },
    ]);
    expect(diffWords("A big dog.", "A dog.")).toEqual([
      { kind: "same", text: "A " },
      { kind: "del", text: "big " },
      { kind: "same", text: "dog." },
    ]);
    expect(diffWords("", "")).toEqual([]);
  });

  it("treats punctuation as words of its own, and apostrophes as part of a word", () => {
    expect(diffWords("Don't go.", "Don't go!")).toEqual([
      { kind: "same", text: "Don't go" },
      { kind: "del", text: "." },
      { kind: "ins", text: "!" },
    ]);
  });
});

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
