import { describe, expect, it } from "vitest";
import { completionFor, namesFor, TIMES } from "./scriptComplete";
import type { ElementType, ScriptLine } from "./script";

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });
/** What's offered at the end of the last line. */
const offered = (lines: ScriptLine[]) => {
  const i = lines.length - 1;
  return completionFor(lines, i, lines[i].text.length);
};

describe("scene headings", () => {
  it("offers INT. and EXT. once something's typed", () => {
    expect(offered([L("scene", "")])).toBeNull();
    expect(offered([L("scene", "e")])).toEqual({ from: 0, items: ["EXT. ", "EST. "], ends: false });
    expect(offered([L("scene", "in")])?.items).toEqual(["INT. ", "INT./EXT. "]);
  });

  it("offers INT. itself once it's typed, before INT./EXT.", () => {
    expect(offered([L("scene", "int.")])).toEqual({ from: 0, items: ["INT. ", "INT./EXT. "], ends: false });
    expect(offered([L("scene", "INT./EXT.")])).toBeNull();
  });

  it("offers places already used, then times of day after the dash", () => {
    const lines = [L("scene", "INT. DINER - NIGHT"), L("action", "x"), L("scene", "EXT. DOCKS - DAY"), L("scene", "int. d")];
    expect(offered(lines)).toEqual({ from: 5, items: ["DINER - ", "DOCKS - "], ends: false });
    const time = offered([L("scene", "INT. DINER - NIGHT"), L("scene", "INT. DINER - ")]);
    expect(time).toEqual({ from: 13, items: TIMES, ends: true });
    expect(offered([L("scene", "INT. DINER - m")])?.items).toEqual(["MORNING", "MOMENTS LATER"].sort((a, b) => TIMES.indexOf(a) - TIMES.indexOf(b)));
  });

  it("offers a place typed in full before longer ones that start with it", () => {
    const lines = [L("scene", "INT. DINER KITCHEN - DAY"), L("scene", "INT. DINER - DAY"), L("scene", "INT. diner")];
    expect(offered(lines)?.items).toEqual(["DINER - ", "DINER KITCHEN - "]);
  });

  it("includes times of day already used that aren't on its list", () => {
    expect(offered([L("scene", "INT. A - GOLDEN HOUR"), L("scene", "INT. B - g")])?.items).toEqual(["GOLDEN HOUR"]);
  });

  it("offers nothing for what's already typed in full, or with the caret before the end", () => {
    expect(offered([L("scene", "INT. A - DAY")])).toBeNull();
    expect(completionFor([L("scene", "INT. A - D")], 0, 3)).toBeNull();
  });
});

describe("characters", () => {
  it("offers names already used, the one who'd answer first", () => {
    const lines = [L("character", "MAYA"), L("dialogue", "Hi."), L("character", "JOE (V.O.)"), L("dialogue", "Hey."), L("character", "")];
    expect(namesFor(lines, 4)).toEqual(["MAYA", "JOE"]);
    expect(offered([...lines.slice(0, 4), L("character", "j")])).toEqual({ from: 0, items: ["JOE"], ends: true });
  });

  it("includes names that only come later in the script", () => {
    const lines = [L("character", ""), L("character", "RUTH")];
    expect(completionFor(lines, 0, 0)).toBeNull(); // nothing typed yet
    expect(namesFor(lines, 0)).toEqual(["RUTH"]);
  });

  it("offers a name typed in full before longer ones, for Enter to keep to it", () => {
    const lines = [L("character", "MAYA'S MOM"), L("character", "MAYA SMITH"), L("character", "MAYA"), L("character", "JOE")];
    expect(offered([...lines, L("character", "maya")])?.items).toEqual(["MAYA", "MAYA SMITH", "MAYA'S MOM"]);
    expect(offered([...lines, L("character", "MAYA ")])?.items).toEqual(["MAYA", "MAYA SMITH"]);
    expect(offered([...lines, L("character", "JOE")])).toBeNull();
  });

  it("offers V.O. and O.S. after a bracket", () => {
    expect(offered([L("character", "MAYA (")])).toEqual({ from: 6, items: ["V.O.)", "O.S.)", "O.C.)"], ends: true });
    expect(offered([L("character", "MAYA (o")])?.items).toEqual(["O.S.)", "O.C.)"]);
    expect(offered([L("character", "MAYA (V.O.")])?.items).toEqual(["V.O.)"]);
    expect(offered([L("character", "MAYA (V.O.)")])).toBeNull();
  });
});

describe("transitions", () => {
  it("offers the usual ones and any already used", () => {
    expect(offered([L("transition", "cu")])?.items).toEqual(["CUT TO:"]);
    expect(offered([L("transition", "WHIP PAN TO:"), L("transition", "w")])?.items).toEqual(["WHIP PAN TO:"]);
  });
});

it("offers nothing in action or dialogue", () => {
  expect(offered([L("action", "int")])).toBeNull();
  expect(offered([L("dialogue", "MA")])).toBeNull();
});
