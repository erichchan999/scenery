// BUG-034: in a shooting script imported from text, a scene put in before
// another and numbered with the letter first (A12) comes in as action, number
// and all. The second test fails while the bug is there.

import { expect, it } from "vitest";
import { parseScriptFile } from "../../../src/importScript";

const SAID = `
     Rain.

                           RUTH
               Where to?

                           LEN
               Home.
`;
const scene = (n: string, heading: string) => `${n.padEnd(5)}${heading.padEnd(55)}${n}\n${SAID}\n`;
/** The second scene's heading as read, of a script of three. */
const read = (n: string) => {
  const { lines } = parseScriptFile("Fare.txt", scene("11", "INT. TAXI - NIGHT") + scene(n, "EXT. MOTORWAY - NIGHT") + scene("12", "INT. OFFICE - DAY"));
  return lines.filter((l) => l.text.includes("MOTORWAY"));
};

it("numbered 11A (a control: this passes)", () => expect(read("11A")).toEqual([{ type: "scene", text: "EXT. MOTORWAY - NIGHT" }]));

it("numbered A12", () => expect(read("A12")).toEqual([{ type: "scene", text: "EXT. MOTORWAY - NIGHT" }]));
