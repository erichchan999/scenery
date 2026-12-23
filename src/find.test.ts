import { describe, expect, it } from "vitest";
import { findIn, firstFrom } from "./find";
import type { ScriptLine } from "./script";

const L = (text: string): ScriptLine => ({ type: "action", text });

describe("finding text in the script", () => {
  const script = [L("INT. TAXI - NIGHT"), L("The taxi stops. Taxi, taxi!"), L(""), L("No cab here.")];

  it("finds every place, capitals or not, in order; nothing for nothing", () => {
    expect(findIn(script, "taxi")).toEqual([
      { line: 0, from: 5, to: 9 },
      { line: 1, from: 4, to: 8 },
      { line: 1, from: 16, to: 20 },
      { line: 1, from: 22, to: 26 },
    ]);
    expect(findIn(script, "")).toEqual([]);
    expect(findIn(script, "bus")).toEqual([]);
  });

  it("finds in a line whose lower case is longer (İ), in the right places, and that itself", () => {
    expect(findIn([L("İstanbul taxi")], "taxi")).toEqual([{ line: 0, from: 9, to: 13 }]);
    expect(findIn([L("To İSTANBUL")], "İstanbul")).toEqual([{ line: 0, from: 3, to: 11 }]);
  });

  it("places found don't overlap", () => {
    expect(findIn([L("aaaa")], "aa")).toEqual([
      { line: 0, from: 0, to: 2 },
      { line: 0, from: 2, to: 4 },
    ]);
  });

  it("the first from the caret is the next at or after it, going round to the first past the last", () => {
    const found = findIn(script, "taxi");
    expect(firstFrom(found, null)).toBe(0);
    expect(firstFrom(found, { line: 1, offset: 5 })).toBe(2);
    expect(firstFrom(found, { line: 1, offset: 16 })).toBe(2);
    expect(firstFrom(found, { line: 3, offset: 0 })).toBe(0);
    expect(firstFrom([], { line: 0, offset: 0 })).toBe(-1);
  });
});
