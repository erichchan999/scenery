import { describe, expect, it } from "vitest";
import type { Board } from "./model";
import { firstDraft } from "./drafts";
import {
  DUPLICATE_OFFSET,
  addDivider,
  addScratchCard,
  addTimelineCard,
  duplicateItems,
  removeItems,
  renameDivider,
  setColor,
  updateCard,
} from "./ops";

const board = (): Board => ({
  title: "T",
  cards: {
    a: { text: "A", color: null },
    b: { text: "B", color: "red" },
    s: { text: "S\nloose", color: null },
  },
  timeline: [
    { type: "divider", id: "d1", label: "Act I" },
    { type: "card", id: "a" },
    { type: "card", id: "b" },
  ],
  scratch: { s: { x: 10, y: 20 } },
  drafts: [firstDraft()],
  people: {},
  deleted: [],
});

const order = (b: Board) => b.timeline.map((i) => i.id);

describe("adding", () => {
  it("adds a scratch card at a point", () => {
    const b = addScratchCard(board(), "n", { x: 5, y: 6 });
    expect(b.scratch.n).toEqual({ x: 5, y: 6 });
    expect(b.cards.n.text).toBe("");
  });

  it("inserts timeline cards and dividers at an index, clamped", () => {
    expect(order(addTimelineCard(board(), "n", 2))).toEqual(["d1", "a", "n", "b"]);
    expect(order(addTimelineCard(board(), "n", 99))).toEqual(["d1", "a", "b", "n"]);
    expect(order(addDivider(board(), "d2", 2, "Act II"))).toEqual(["d1", "a", "d2", "b"]);
  });

  it("doesn't touch the original board", () => {
    const original = board();
    addTimelineCard(original, "n", 0);
    expect(order(original)).toEqual(["d1", "a", "b"]);
    expect(original.cards.n).toBeUndefined();
  });
});

describe("editing", () => {
  it("updates a card and returns the same board when nothing changed", () => {
    const b = board();
    expect(updateCard(b, "a", { text: "A2" }).cards.a.text).toBe("A2");
    expect(updateCard(b, "a", { text: "A" })).toBe(b);
    expect(updateCard(b, "missing", { text: "x" })).toBe(b);
  });

  it("renames a divider", () => {
    const b = renameDivider(board(), "d1", "Prologue");
    expect(b.timeline[0]).toEqual({ type: "divider", id: "d1", label: "Prologue" });
    const same = board();
    expect(renameDivider(same, "d1", "Act I")).toBe(same);
  });

  it("colours only cards, and skips no-ops", () => {
    const b = setColor(board(), ["a", "b", "d1"], "teal");
    expect(b.cards.a.color).toBe("teal");
    expect(b.cards.b.color).toBe("teal");
    const same = board();
    expect(setColor(same, ["b"], "red")).toBe(same);
  });
});

describe("removeItems", () => {
  it("removes cards from wherever they are, and dividers", () => {
    const b = removeItems(board(), ["a", "s", "d1"]);
    expect(order(b)).toEqual(["b"]);
    expect(b.cards.a).toBeUndefined();
    expect(b.cards.s).toBeUndefined();
    expect(b.scratch.s).toBeUndefined();
  });

  it("returns the same board when nothing matches", () => {
    const b = board();
    expect(removeItems(b, ["nope"])).toBe(b);
  });
});

describe("duplicateItems", () => {
  let n = 0;
  const newId = (kind: "card" | "divider") => `${kind}${++n}`;

  it("puts timeline copies right after their originals", () => {
    n = 0;
    const { board: b, created } = duplicateItems(board(), ["a", "d1"], newId);
    expect(order(b)).toEqual(["d1", "divider1", "a", "card2", "b"]);
    expect(created).toEqual(["divider1", "card2"]);
    expect(b.cards.card2).toEqual(b.cards.a);
    expect(b.cards.card2).not.toBe(b.cards.a);
  });

  it("gives every copy its own id, even if the id maker repeats itself", () => {
    let k = 0;
    const repeats = (kind: string) => `${kind}${Math.floor(k++ / 2)}`; // card0, card0, card1, card1...
    const { created } = duplicateItems(board(), ["a", "b", "s"], repeats);
    expect(created).toEqual(["card0", "card1", "card2"]);
  });

  it("offsets scratch copies", () => {
    n = 0;
    const { board: b, created } = duplicateItems(board(), ["s"], newId);
    expect(created).toEqual(["card1"]);
    expect(b.scratch.card1).toEqual({ x: 10 + DUPLICATE_OFFSET, y: 20 + DUPLICATE_OFFSET });
    expect(b.cards.card1.text).toBe("S\nloose");
  });
});
