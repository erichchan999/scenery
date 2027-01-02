// BUG-033: a Fountain file's title page whose first key isn't one that
// Scenery has a place for comes in as action, all of it. The second test
// fails while the bug is there.

import { expect, it } from "vitest";
import { parseFountain } from "../../../src/importScript";

const read = (keys: string[]) => {
  const { title, titlePage, lines } = parseFountain(`${keys.join("\n")}\n\nINT. TAXI - NIGHT\n\nRain.\n`);
  return { title, authors: titlePage.authors, lines: lines.map((l) => l.text) };
};
const want = { title: "The Last Fare", authors: "Ruth Okafor", lines: ["INT. TAXI - NIGHT", "Rain."] };

it("a key it has no place for, further down (a control: this passes)", () => {
  expect(read(["Title: The Last Fare", "Episode: 101", "Author: Ruth Okafor"])).toEqual(want);
});

it("...and at the top", () => {
  expect(read(["Episode: 101", "Title: The Last Fare", "Author: Ruth Okafor"])).toEqual(want);
});
