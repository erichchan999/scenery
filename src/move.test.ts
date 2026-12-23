import { describe, expect, it } from "vitest";
import type { Board } from "./model";
import { firstDraft } from "./drafts";
import { CASCADE_STEP, moveToScratch, moveToTimeline, orderedDragIds, scratchDropLayout, withSections } from "./ops";
import { sectionInsertion, timelineInsertion, type FlowItem } from "./dropTarget";

const board = (): Board => ({
  title: "T",
  cards: Object.fromEntries(["a", "b", "c", "d", "s", "t"].map((id) => [id, { text: id, color: null }])),
  timeline: [
    { type: "divider", id: "d1", label: "Act I" },
    { type: "card", id: "a" },
    { type: "card", id: "b" },
    { type: "divider", id: "d2", label: "Act II" },
    { type: "card", id: "c" },
    { type: "card", id: "d" },
  ],
  scratch: { s: { x: 100, y: 50 }, t: { x: 10, y: 300 } },
  drafts: [firstDraft()],
  people: {},
  deleted: [],
});
const order = (b: Board) => b.timeline.map((i) => i.id);

describe("orderedDragIds", () => {
  it("puts timeline items in story order, then scratch cards top to bottom", () => {
    expect(orderedDragIds(board(), ["t", "c", "s", "a"])).toEqual(["a", "c", "s", "t"]);
  });
});

describe("withSections", () => {
  it("a divider brings the cards it starts, up to the next divider; a card brings only itself", () => {
    expect(orderedDragIds(board(), withSections(board(), ["d1"]))).toEqual(["d1", "a", "b"]);
    expect(orderedDragIds(board(), withSections(board(), ["d2", "s"]))).toEqual(["d2", "c", "d", "s"]);
    expect(orderedDragIds(board(), withSections(board(), ["b", "d2"]))).toEqual(["b", "d2", "c", "d"]);
    expect([...withSections(board(), ["a"])]).toEqual(["a"]);
  });
});

describe("moveToTimeline", () => {
  it("moves a card later in the story", () => {
    // Drop before "d" (index 5): a ends up between c and d.
    expect(order(moveToTimeline(board(), ["a"], 5))).toEqual(["d1", "b", "d2", "c", "a", "d"]);
  });

  it("moves a card earlier in the story", () => {
    expect(order(moveToTimeline(board(), ["d"], 1))).toEqual(["d1", "d", "a", "b", "d2", "c"]);
  });

  it("moves several as one block, in the order given", () => {
    expect(order(moveToTimeline(board(), ["a", "c"], 6))).toEqual(["d1", "b", "d2", "d", "a", "c"]);
  });

  it("moves a divider and its cards before another, or to the end", () => {
    expect(order(moveToTimeline(board(), ["d2", "c", "d"], 0))).toEqual(["d2", "c", "d", "d1", "a", "b"]);
    expect(order(moveToTimeline(board(), ["d1", "a", "b"], 6))).toEqual(["d2", "c", "d", "d1", "a", "b"]);
    // Before the one after it: where it already is.
    const b = board();
    expect(moveToTimeline(b, ["d1", "a", "b"], 3)).toBe(b);
  });

  it("brings scratch cards into the story and out of the scratch area", () => {
    const b = moveToTimeline(board(), ["s"], 3);
    expect(order(b)).toEqual(["d1", "a", "b", "s", "d2", "c", "d"]);
    expect(b.scratch.s).toBeUndefined();
    expect(b.scratch.t).toBeDefined();
  });

  it("dropping where it already is changes nothing", () => {
    const b = board();
    expect(moveToTimeline(b, ["a"], 1)).toBe(b);
    expect(moveToTimeline(b, ["a"], 2)).toBe(b);
    expect(moveToTimeline(b, ["nope"], 0)).toBe(b);
  });
});

describe("moveToScratch", () => {
  it("takes cards out of the story into the scratch area", () => {
    const b = moveToScratch(board(), { a: { x: 5, y: 6 } });
    expect(order(b)).toEqual(["d1", "b", "d2", "c", "d"]);
    expect(b.scratch.a).toEqual({ x: 5, y: 6 });
  });

  it("brings moved cards to the front", () => {
    const b = moveToScratch(board(), { s: { x: 1, y: 2 } });
    expect(Object.keys(b.scratch)).toEqual(["t", "s"]);
  });

  it("ignores dividers, and changes nothing if nothing moved", () => {
    const b = board();
    expect(moveToScratch(b, { d1: { x: 0, y: 0 } })).toBe(b);
    expect(moveToScratch(b, { s: { x: 100, y: 50 } })).toBe(b);
  });
});

describe("scratchDropLayout", () => {
  it("keeps scratch cards' layout relative to the grabbed one", () => {
    const out = scratchDropLayout(board(), ["s", "t"], "s", { x: 500, y: 500 });
    expect(out).toEqual({ s: { x: 500, y: 500 }, t: { x: 410, y: 750 } });
  });

  it("fans timeline cards out from the grabbed card", () => {
    const out = scratchDropLayout(board(), ["a", "c"], "c", { x: 0, y: 0 });
    expect(out.c).toEqual({ x: 0, y: 0 });
    expect(out.a).toEqual({ x: CASCADE_STEP, y: CASCADE_STEP });
  });

  it("mixes both, and leaves dividers out", () => {
    const out = scratchDropLayout(board(), ["d2", "a", "s", "t"], "a", { x: 0, y: 0 });
    expect(Object.keys(out).sort()).toEqual(["a", "s", "t"]);
    expect(out.a).toEqual({ x: 0, y: 0 });
    expect(out.s).toEqual({ x: CASCADE_STEP, y: CASCADE_STEP });
    expect(out.t).toEqual({ x: CASCADE_STEP - 90, y: CASCADE_STEP + 250 });
  });
});

describe("timelineInsertion", () => {
  // ACT I / [a][b] / ACT II / [c] / [d] (d wrapped onto its own row)
  const rect = (left: number, top: number, width = 176, height = 112) => ({ left, top, width, height });
  const items: FlowItem[] = [
    { rect: rect(0, 0, 1000, 20), divider: true },
    { rect: rect(0, 30), divider: false },
    { rect: rect(186, 30), divider: false },
    { rect: rect(0, 152, 1000, 20), divider: true },
    { rect: rect(0, 182), divider: false },
    { rect: rect(0, 304), divider: false },
  ];
  const flow = rect(0, 0, 1000, 416);
  const at = (x: number, y: number) => timelineInsertion(items, { x, y }, flow);

  it("left half of a card: before it", () => {
    const r = at(200, 80);
    expect(r.index).toBe(2);
    expect(r.marker).toMatchObject({ x: 186 - 5 - 1.5, y: 30, w: 3, h: 112 });
  });

  it("right of a row's last card: after it", () => {
    const r = at(600, 80);
    expect(r.index).toBe(3);
    expect(r.marker.x).toBe(186 + 176 + 5 - 1.5);
  });

  it("top half of a divider: end of the act before", () => {
    const r = at(400, 155);
    expect(r.index).toBe(3);
    expect(r.marker.x).toBe(186 + 176 + 5 - 1.5);
  });

  it("bottom half of a divider: start of its act", () => {
    const r = at(400, 168);
    expect(r.index).toBe(4);
    expect(r.marker).toMatchObject({ x: -5 - 1.5, y: 182 });
  });

  it("in a wrapped row and below everything: at the end", () => {
    expect(at(150, 350).index).toBe(6);
    expect(at(50, 2000).index).toBe(6);
  });

  it("a divider goes before the nearest of the others or at the end, never in among cards", () => {
    const section = (x: number, y: number) => sectionInsertion(items, { x, y }, flow);
    expect(section(200, 60).index).toBe(0); // over ACT I's cards, nearer its start
    expect(section(200, 100).index).toBe(3); // nearer ACT II's
    expect(section(200, 100).marker).toEqual({ x: 0, y: 152 - 5 - 1.5, w: 1000, h: 3 }); // a line across, above it
    expect(section(5, 240).index).toBe(3);
    expect(section(5, 330).index).toBe(6);
    expect(section(5, 2000)).toEqual({ index: 6, marker: { x: 0, y: 416 + 5 - 1.5, w: 1000, h: 3 } });
    // Cards before the first divider are nobody's: it goes after them.
    const loose = items.slice(1);
    expect(sectionInsertion(loose, { x: 0, y: 0 }, flow).index).toBe(2);
  });

  it("an empty timeline takes it at the start", () => {
    expect(timelineInsertion([], { x: 5, y: 5 }, flow).index).toBe(0);
  });
});
