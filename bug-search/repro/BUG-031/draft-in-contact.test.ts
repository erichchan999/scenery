// BUG-031: in a script imported from text, a title page with contact details
// at the left and the draft at the right of the same rows (as Scenery prints
// it) comes in with both as contact details. The second test fails while the
// bug is there.

import { expect, it } from "vitest";
import { parseScriptFile } from "../../../src/importScript";

/** As `pdftotext -layout` has a page that Scenery printed. */
const page = (foot: string[]) => `                      THE LAST FARE

                        Written by

                       Ruth Okafor




${foot.join("\n")}


INT. TAXI - NIGHT

Rain.

                      RUTH
          Where to?

                      LEN
          Home.
`;
const read = (foot: string[]) => {
  const { contact, draft } = parseScriptFile("Fare.txt", page(foot)).titlePage;
  return { contact, draft };
};
const want = { contact: "ruth@example.com\n555 0100", draft: "Second draft\n3 January 2027" };

it("the draft on rows of its own, above (a control: this passes)", () => {
  expect(read(["                                             Second draft", "                                           3 January 2027", "", "ruth@example.com", "555 0100"])).toEqual(want);
});

it("the two on the same rows", () => {
  expect(read(["ruth@example.com                             Second draft", "555 0100                                   3 January 2027"])).toEqual(want);
});
