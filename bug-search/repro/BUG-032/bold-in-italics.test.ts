// BUG-032: in an imported Fountain file, bold inside italics leaves asterisks
// in the script, and some of it unmarked. The last two tests fail while the
// bug is there.

import { expect, it } from "vitest";
import { parseFountain } from "../../../src/importScript";
import { runsOf } from "../../../src/script";

/** A line of action's runs as read: bold 1, italic 2, both 3. */
const read = (action: string) => {
  const l = parseFountain(`INT. TAXI - NIGHT\n\n${action}\n`).lines[1];
  return runsOf(l.text, l.style).map((r) => [r.text, r.mark]);
};

it("italics inside bold (a control: this passes)", () => {
  expect(read("It is **far *too* late** now.")).toEqual([["It is ", 0], ["far ", 1], ["too", 3], [" late", 1], [" now.", 0]]);
});

it("bold in the middle of italics", () => {
  expect(read("It is *far **too** late* now.")).toEqual([["It is ", 0], ["far ", 2], ["too", 3], [" late", 2], [" now.", 0]]);
});

it("bold at the end of italics", () => {
  expect(read("It is *far **too*** late.")).toEqual([["It is ", 0], ["far ", 2], ["too", 3], [" late.", 0]]);
});
