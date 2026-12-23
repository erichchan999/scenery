import { describe, expect, it } from "vitest";
import { firstDraft } from "./drafts";
import { DEFAULT_VIEW, emptyBoard, serialize } from "./fileFormat";
import type { Board, ColorName } from "./model";
import type { Script, ScriptLine } from "./script";
import { overview } from "./summary";
import { cardSize } from "./components/ProjectPreview";

/** A project with these cards in its timeline ("|" is a divider) and in its scratch area, each by its text. */
function project({ timeline = [], scratch = [], script = [], color = null }: { timeline?: string[]; scratch?: string[]; script?: Script; color?: ColorName | null }): Board {
  const b = emptyBoard("T");
  const add = (text: string) => {
    const id = `c${Object.keys(b.cards).length}`;
    b.cards[id] = { text, color };
    return id;
  };
  return {
    ...b,
    timeline: timeline.map((t, i) => (t === "|" ? { type: "divider", id: `d${i}`, label: "" } : { type: "card", id: add(t) })),
    scratch: Object.fromEntries(scratch.map((t) => [add(t), { x: 0, y: 0 }])),
    drafts: script.length ? [firstDraft(script)] : b.drafts,
  };
}
const read = (b: Board, draft = DEFAULT_VIEW.draft) => overview(serialize(b, { ...DEFAULT_VIEW, draft }));
const line = (type: ScriptLine["type"], text: string): ScriptLine => ({ type, text });
const filled = (n: number) => Array.from({ length: n }, () => "x");

describe("what's in a project, in words", () => {
  it("counts its cards, pages and drafts, leaving out what there's none of", () => {
    expect(read(project({})).summary).toBe("Empty");
    expect(read(project({ timeline: ["a"] })).summary).toBe("1 card");
    expect(read(project({ timeline: ["a", "|", "b"], scratch: ["c"] })).summary).toBe("3 cards");
    expect(read(project({ script: [line("action", "Rain.")] })).summary).toBe("1 page");
    const b = project({ timeline: ["a"], script: [line("action", "Rain.")] });
    expect(read({ ...b, drafts: [...b.drafts, { ...b.drafts[0], id: "d_2" }] }).summary).toBe("1 card · 1 page · 2 drafts");
  });
});

describe("a project in small", () => {
  const rows = (b: Board) => read(b).preview.rows.map((r) => r.length);

  it("has the timeline's cards in order, a divider starting a new row", () => {
    expect(rows(project({ timeline: ["a", "b", "|", "c"] }))).toEqual([2, 1]);
    // Between two dividers, or before the first: nothing to draw.
    expect(rows(project({ timeline: ["|", "a", "|", "|", "b", "c", "|"] }))).toEqual([1, 2]);
    expect(rows(project({ timeline: ["|"] }))).toEqual([]);
  });

  it("has the scratch area's cards only when there are none in the timeline", () => {
    expect(rows(project({ timeline: ["a"], scratch: ["b", "c"] }))).toEqual([1]);
    expect(rows(project({ scratch: ["b", "c"] }))).toEqual([2]);
  });

  it("has each card's colour, and how full it is", () => {
    const [[blank, half, full]] = read(project({ timeline: ["  ", "x".repeat(60), "x".repeat(500)], color: "teal" })).preview.rows;
    expect(blank).toEqual({ color: "teal", ink: 0 });
    expect(half.ink).toBe(0.5);
    expect(full.ink).toBe(1);
  });

  it("has the script's first lines as they're printed, without the empty ones", () => {
    const script: Script = [
      line("transition", "Fade in:"),
      line("scene", "int. taxi - night"),
      line("action", ""),
      line("action", "  Rain."),
      line("character", "Ruth"),
      line("parenthetical", "quietly"),
      line("dialogue", "No."),
      line("transition", "Cut to:"),
    ];
    expect(read(project({ script })).preview.script).toEqual([
      // At the left margin, where action goes.
      { type: "action", text: "FADE IN:" },
      { type: "scene", text: "INT. TAXI - NIGHT" },
      { type: "action", text: "Rain." },
      { type: "character", text: "RUTH" },
      { type: "parenthetical", text: "(quietly)" },
      { type: "dialogue", text: "No." },
      { type: "transition", text: "CUT TO:" },
    ]);
  });

  it("has the script of the draft it was left on", () => {
    const b = project({ script: [line("action", "Old.")] });
    const two = { ...b, drafts: [...b.drafts, { ...b.drafts[0], id: "d_2", script: [line("action", "New.")] }] };
    expect(read(two, b.drafts[0].id).preview.script).toEqual([{ type: "action", text: "Old." }]);
    expect(read(two, "d_2").preview.script).toEqual([{ type: "action", text: "New." }]);
  });

  it("stays small, however big the project", () => {
    const { rows, script } = read(project({ timeline: [...filled(30), "|", ...filled(30)], script: filled(100).map((t) => line("action", t)) })).preview;
    expect(rows.map((r) => r.length)).toEqual([30, 10]);
    expect(script).toHaveLength(16);
    const long = read(project({ script: [line("action", "x".repeat(600)), line("action", "y".repeat(600)), line("action", "z")] })).preview.script;
    expect(long.map((l) => l.text.length)).toEqual([600, 400]);
    expect(read(project({ scratch: filled(60) })).preview.rows.map((r) => r.length)).toEqual([40]);
  });

  it("is nothing at all when the project can't be read", () => {
    expect(overview("not a project")).toEqual({ summary: "", preview: { rows: [], script: [] } });
  });
});

describe("the size its cards are drawn at", () => {
  it("is the biggest they all fit at", () => {
    expect(cardSize([1], 232, 144)).toEqual({ w: 54, h: 35 });
    expect(cardSize([5, 8, 11, 6], 232, 144)).toEqual({ w: 25, h: 16 });
    // The same cards in less room.
    expect(cardSize([5, 8, 11, 6], 112, 144)).toEqual({ w: 19, h: 12 });
  });

  it("stops getting smaller while a card still looks like one", () => {
    expect(cardSize(Array(40).fill(1), 112, 144).w).toBe(16);
  });
});
