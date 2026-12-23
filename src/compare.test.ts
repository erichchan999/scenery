import { describe, expect, it } from "vitest";
import { compareDrafts, lineRows, sections, tally } from "./compare";
import type { ElementType, ScriptLine } from "./script";

const l = (type: ElementType, text: string): ScriptLine => ({ type, text });
const scene = (heading: string, ...rest: ScriptLine[]) => [l("scene", heading), ...rest];

const diner = scene("INT. DINER - NIGHT", l("action", "Rain on the windows."), l("character", "MAYA"), l("dialogue", "Coffee. Black."));
const street = scene("EXT. STREET - NIGHT", l("action", "A taxi idles at the kerb."), l("action", "Its meter ticks over."));
const bank = scene("INT. BANK - DAY", l("action", "The vault door stands open."), l("character", "RUTH"), l("dialogue", "Too easy."));
const roof = scene("EXT. ROOF - DAWN", l("action", "Pigeons scatter as the door bangs open."), l("character", "MAYA"), l("dialogue", "Nobody follow me."));

describe("a draft cut into its scenes", () => {
  it("each from a scene heading to the next, numbered; what comes before the first is a section of its own", () => {
    const s = sections([l("transition", "FADE IN:"), ...diner, l("action", ""), ...street]);
    expect(s.map((x) => [x.number, x.heading, x.lines.length])).toEqual([
      [0, "", 1],
      [1, "INT. DINER - NIGHT", 4],
      [2, "EXT. STREET - NIGHT", 3],
    ]);
  });
});

describe("two drafts compared, scene by scene", () => {
  it("scenes the same are the same; one rewritten is lined up element by element", () => {
    const rewritten = scene("INT. BANK - DAY", l("action", "The vault door is shut tight."), l("character", "RUTH"), l("dialogue", "Too easy."), l("dialogue", "Way too easy."));
    const rows = compareDrafts([...diner, ...bank], [...diner, ...rewritten]);
    expect(rows.map((r) => r.kind)).toEqual(["same", "changed"]);
    expect(rows[1].lines.map((x) => x.kind)).toEqual(["same", "changed", "same", "same", "added"]);
  });

  it("a scene that reads the same is the same, however it was typed: its capitals, brackets and spaces", () => {
    const typed = scene("int. diner  - night", l("action", "Rain on the windows. "), l("character", "maya"), l("parenthetical", "beat"), l("dialogue", "Coffee. Black."));
    const read = scene("INT. DINER - NIGHT", l("action", "Rain on the windows."), l("character", "MAYA"), l("parenthetical", "(beat)"), l("dialogue", "Coffee. Black."));
    expect(compareDrafts(typed, read).map((r) => r.kind)).toEqual(["same"]);
  });

  it("a scene only in the newer draft is new; one only in the older was cut, and stays where it was", () => {
    const rows = compareDrafts([...diner, ...street, ...bank], [...diner, ...roof, ...bank]);
    expect(rows.map((r) => [r.kind, r.old?.heading ?? null, r.new?.heading ?? null])).toEqual([
      ["same", "INT. DINER - NIGHT", "INT. DINER - NIGHT"],
      ["removed", "EXT. STREET - NIGHT", null],
      ["added", null, "EXT. ROOF - DAWN"],
      ["same", "INT. BANK - DAY", "INT. BANK - DAY"],
    ]);
    expect(tally(rows)).toEqual({ changed: 0, added: 1, removed: 1, moved: 0, same: 2 });
  });

  it("a scene moved is found where it went, and said to have moved", () => {
    const rows = compareDrafts([...diner, ...street, ...bank, ...roof], [...diner, ...bank, ...roof, ...street]);
    expect(rows.map((r) => [r.kind, r.moved, r.new?.heading])).toEqual([
      ["same", false, "INT. DINER - NIGHT"],
      ["same", false, "INT. BANK - DAY"],
      ["same", false, "EXT. ROOF - DAWN"],
      ["same", true, "EXT. STREET - NIGHT"],
    ]);
    expect(rows[3].old?.number).toBe(2);
    expect(rows[3].new?.number).toBe(4);
  });

  it("a scene with a new heading but much the same in it is the same scene, rewritten; so is one with the same heading, much rewritten", () => {
    const renamed = scene("EXT. STREET - DAWN", l("action", "A taxi idles at the kerb."), l("action", "Its meter ticks over."));
    let rows = compareDrafts([...diner, ...street], [...diner, ...renamed]);
    expect(rows.map((r) => r.kind)).toEqual(["same", "changed"]);
    expect(rows[1].lines[0]).toEqual({ kind: "changed", old: 0, new: 0 });

    const redone = scene("EXT. STREET - NIGHT", l("action", "Empty. Then headlights, far off."), l("action", "A taxi crawls up to the kerb."));
    rows = compareDrafts([...diner, ...street], [...diner, ...redone]);
    expect(rows.map((r) => r.kind)).toEqual(["same", "changed"]);
  });

  it("a scene wholly different is one cut and another new", () => {
    const other = scene("INT. GARAGE - NIGHT", l("action", "Oil drips from a jacked-up van."));
    const rows = compareDrafts([...diner, ...street], [...diner, ...other]);
    expect(rows.map((r) => r.kind)).toEqual(["same", "removed", "added"]);
  });
});

describe("a scene's elements lined up", () => {
  it("those that stay, beside each other; a passage rewritten, side by side; extra lines on one side only", () => {
    const a = [l("action", "One."), l("action", "Two."), l("action", "Three.")];
    const b = [l("action", "One."), l("action", "Deux."), l("action", "Drei."), l("action", "Three.")];
    expect(lineRows(a, b)).toEqual([
      { kind: "same", old: 0, new: 0 },
      { kind: "changed", old: 1, new: 1 },
      { kind: "added", old: null, new: 2 },
      { kind: "same", old: 2, new: 3 },
    ]);
  });

  it("a line with something in it made bold, italic or underlined is changed, though its words aren't", () => {
    const marked = { ...l("action", "One more."), style: "000444400" };
    expect(lineRows([l("action", "One more.")], [marked])).toEqual([{ kind: "changed", old: 0, new: 0 }]);
    expect(lineRows([marked], [marked])).toEqual([{ kind: "same", old: 0, new: 0 }]);
  });

  it("an element changed to another is changed, though its words aren't", () => {
    expect(lineRows([l("action", "MAYA")], [l("character", "MAYA")])).toEqual([{ kind: "changed", old: 0, new: 0 }]);
  });
});
