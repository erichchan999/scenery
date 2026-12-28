// BUG-006, without a browser: a note's first words, cut short for the card
// of a comment on it, can be cut in the middle of an emoji. The first test,
// a control, passes either way.

import { expect, it } from "vitest";
import { bodySummary, textBlock } from "../../../src/blocks";

/** Half of a character made of two (as an emoji is), without its other half. */
const HALF = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const summary = (before: number) => bodySummary([textBlock(`${"x".repeat(before)}😀 and more words after it`)], 48);

it("an emoji well before the cut is whole (as it should be)", () => {
  expect(summary(10)).toContain("😀");
  expect(summary(10)).not.toMatch(HALF);
});

it("an emoji where the words are cut is whole, or left out", () => {
  expect(summary(46)).not.toMatch(HALF);
});
