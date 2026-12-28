// BUG-007: with scenes that are word for word the same in a script (headings
// alone, in an outline), one of them cut or put in makes Compare drafts say
// another was moved. The first test, a control, passes either way.

import { expect, it } from "vitest";
import { compareDrafts, tally } from "../../../src/compare";
import { lineOf, type Script } from "../../../src/script";

const outline = (...headings: string[]): Script => headings.map((h) => lineOf("scene", h));
const CAR = "INT. CAR - DAY";
const HOUSE = "INT. HOUSE - DAY";
const counts = (older: Script, newer: Script) => tally(compareDrafts(older, newer));

it("the last of two the same cut: one cut, none moved (as it should be)", () => {
  expect(counts(outline(CAR, HOUSE, CAR), outline(CAR, HOUSE))).toMatchObject({ removed: 1, moved: 0, same: 2 });
});

it("the first of two the same cut: one cut, none moved", () => {
  expect(counts(outline(CAR, HOUSE, CAR), outline(HOUSE, CAR))).toMatchObject({ removed: 1, moved: 0, same: 2 });
});

it("one the same put in before another: one new, none moved", () => {
  expect(counts(outline(HOUSE, CAR), outline(CAR, HOUSE, CAR))).toMatchObject({ added: 1, moved: 0, same: 2 });
});
