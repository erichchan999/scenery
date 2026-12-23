import { describe, expect, it } from "vitest";
import {
  atLeft,
  spaceBefore,
  continuedLines,
  cycleElement,
  elementStyles,
  inParens,
  joinWithNext,
  joinWithPrevious,
  lineAt,
  linesOf,
  linesToText,
  looksLikeSceneHeading,
  ordered,
  plainText,
  readScript,
  replace,
  setElement,
  slice,
  speakerName,
  splitLine,
  textToLines,
  type ElementType,
  type ScriptLine,
} from "./script";

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });
const at = (line: number, offset: number) => ({ line, offset });

describe("splitLine: Enter", () => {
  it("goes on to the element that usually comes next, at the end of a line", () => {
    const next = (type: ElementType, text = "X") => splitLine([L(type, text)], at(0, text.length)).lines[1].type;
    expect(next("scene")).toBe("action");
    expect(next("action")).toBe("action");
    expect(next("character")).toBe("dialogue");
    expect(next("parenthetical", "(beat)")).toBe("dialogue");
    expect(next("dialogue")).toBe("action");
    expect(next("transition")).toBe("scene");
    expect(next("shot")).toBe("action");
  });

  it("puts the caret at the start of the new line, and keeps the line it left as it was", () => {
    const lines = [L("scene", "INT. DINER - NIGHT")];
    const r = splitLine(lines, at(0, 18));
    expect(r.lines).toEqual([L("scene", "INT. DINER - NIGHT"), L("action", "")]);
    expect(r.lines[0]).toBe(lines[0]);
    expect(r.caret).toEqual(at(1, 0));
  });

  it("splits a line in the middle into two of the same element", () => {
    const r = splitLine([L("action", "She runs. He waits.")], at(0, 10));
    expect(r.lines).toEqual([L("action", "She runs. "), L("action", "He waits.")]);
    expect(r.caret).toEqual(at(1, 0));
  });

  it("at the start of a line, opens an empty line above it and the caret stays with the text", () => {
    const r = splitLine([L("dialogue", "Hello.")], at(0, 0));
    expect(r.lines).toEqual([L("dialogue", ""), L("dialogue", "Hello.")]);
    expect(r.caret).toEqual(at(1, 0));
  });

  it("Shift+Enter: always the same element", () => {
    expect(splitLine([L("character", "MAYA")], at(0, 4), true).lines[1]).toEqual(L("character", ""));
  });

  it("ends a parenthetical with Enter just inside its closing bracket, and closes one typed without it", () => {
    expect(splitLine([L("parenthetical", "(beat)")], at(0, 5)).lines).toEqual([L("parenthetical", "(beat)"), L("dialogue", "")]);
    expect(splitLine([L("parenthetical", "(beat")], at(0, 5)).lines).toEqual([L("parenthetical", "(beat)"), L("dialogue", "")]);
  });

  it("drops spaces left at the end of the line it ends", () => {
    expect(splitLine([L("action", "Done.   ")], at(0, 8)).lines[0]).toEqual(L("action", "Done."));
  });
});

describe("joining lines: Backspace at a line's start, Delete at its end", () => {
  it("joins a line to the one before, which keeps its element", () => {
    const r = joinWithPrevious([L("action", "One."), L("dialogue", " Two.")], 1)!;
    expect(r.lines).toEqual([L("action", "One. Two.")]);
    expect(r.caret).toEqual(at(0, 4));
  });

  it("an empty line before just goes, and the line keeps its element", () => {
    const r = joinWithPrevious([L("action", ""), L("character", "MAYA")], 1)!;
    expect(r.lines).toEqual([L("character", "MAYA")]);
    expect(r.caret).toEqual(at(0, 0));
  });

  it("an empty line goes, the caret at the end of the line before", () => {
    const r = joinWithPrevious([L("dialogue", "Hi."), L("action", "")], 1)!;
    expect(r.lines).toEqual([L("dialogue", "Hi.")]);
    expect(r.caret).toEqual(at(0, 3));
  });

  it("does nothing at the very start or end", () => {
    expect(joinWithPrevious([L("action", "A")], 0)).toBeNull();
    expect(joinWithNext([L("action", "A")], 0)).toBeNull();
  });

  it("Delete at a line's end brings the next line up", () => {
    const r = joinWithNext([L("action", "One."), L("action", " Two.")], 0)!;
    expect(r.lines).toEqual([L("action", "One. Two.")]);
    expect(r.caret).toEqual(at(0, 4));
  });
});

describe("replace: typing over a selection, pasting", () => {
  it("returns the same lines when nothing changes", () => {
    const lines = [L("action", "Same.")];
    expect(replace(lines, at(0, 0), at(0, 0), "").lines).toBe(lines);
  });

  it("joins what's left of the first and last lines into the first line's element", () => {
    const r = replace([L("action", "Keep this. Drop"), L("character", "MAYA"), L("dialogue", "that. And this.")], at(0, 11), at(2, 6), "");
    expect(r.lines).toEqual([L("action", "Keep this. And this.")]);
    expect(r.caret).toEqual(at(0, 11));
  });

  it("pasted lines keep their elements where they start or end a line", () => {
    const pasted = [L("character", "JOE"), L("dialogue", "Hi.")];
    const r = replace([L("action", "")], at(0, 0), at(0, 0), pasted);
    expect(r.lines).toEqual(pasted);
    expect(r.caret).toEqual(at(1, 3));
  });

  it("pasted lines joined to text already there take that line's element", () => {
    const r = replace([L("action", "Before after")], at(0, 7), at(0, 7), [L("character", "JOE"), L("dialogue", "Hi.")]);
    expect(r.lines).toEqual([L("action", "Before JOE"), L("action", "Hi.after")]);
  });

  it("one pasted line on a line of its own keeps its element", () => {
    expect(replace([L("action", "")], at(0, 0), at(0, 0), [L("transition", "CUT TO:")]).lines).toEqual([L("transition", "CUT TO:")]);
    expect(replace([L("action", "x")], at(0, 1), at(0, 1), [L("transition", "CUT TO:")]).lines).toEqual([L("action", "xCUT TO:")]);
  });
});

describe("replace: a whole line selected (to the start of the next, as Shift+↓ or a triple-click leaves it)", () => {
  const script = () => [L("action", "One two."), L("character", "MAYA"), L("dialogue", "Hi.")];

  it("deleting it takes the line away; the next keeps its element", () => {
    const r = replace(script(), at(0, 0), at(1, 0), "");
    expect(r.lines).toEqual([L("character", "MAYA"), L("dialogue", "Hi.")]);
    expect(r.caret).toEqual(at(0, 0));
    expect(replace(script(), at(0, 0), at(2, 0), "").lines).toEqual([L("dialogue", "Hi.")]);
  });

  it("deleting from a line's start into the next: what's left keeps its element", () => {
    expect(replace(script(), at(0, 0), at(1, 2), "").lines).toEqual([L("character", "YA"), L("dialogue", "Hi.")]);
  });

  it("deleting from inside a line to the next one's start joins them, as text does", () => {
    expect(replace(script(), at(0, 3), at(1, 0), "").lines).toEqual([L("action", "OneMAYA"), L("dialogue", "Hi.")]);
  });

  it("typing over it replaces the line's text and leaves the next line be", () => {
    const r = replace(script(), at(0, 0), at(1, 0), "X");
    expect(r.lines).toEqual([L("action", "X"), L("character", "MAYA"), L("dialogue", "Hi.")]);
    expect(r.caret).toEqual(at(0, 1));
    expect(replace(script(), at(0, 0), at(2, 0), "X").lines).toEqual([L("action", "X"), L("dialogue", "Hi.")]);
  });

  it("lines pasted over it take its place; the next line stays as it was", () => {
    const r = replace(script(), at(0, 0), at(1, 0), [L("scene", "INT. A"), L("action", "B.")]);
    expect(r.lines).toEqual([L("scene", "INT. A"), L("action", "B."), L("character", "MAYA"), L("dialogue", "Hi.")]);
  });

  it("a line copied with its line break goes in above the line it's pasted at", () => {
    const copied = slice(script(), at(0, 0), at(1, 0));
    expect(copied).toEqual([L("action", "One two."), L("character", "")]);
    const lines = [L("scene", "INT. A"), L("dialogue", "Hey.")];
    const r = replace(lines, at(1, 0), at(1, 0), copied);
    expect(r.lines).toEqual([L("scene", "INT. A"), L("action", "One two."), L("dialogue", "Hey.")]);
    expect(r.caret).toEqual(at(2, 0));
    // Over a whole line: in its place.
    expect(replace(lines, at(0, 0), at(1, 0), copied).lines).toEqual([L("action", "One two."), L("dialogue", "Hey.")]);
    // On an empty line: above it, the empty line staying what it was.
    expect(replace([L("shot", "")], at(0, 0), at(0, 0), copied).lines).toEqual([L("action", "One two."), L("shot", "")]);
  });
});

describe("selections", () => {
  it("orders a selection made backwards", () => {
    expect(ordered({ anchor: at(1, 2), focus: at(0, 1) })).toEqual([at(0, 1), at(1, 2)]);
  });

  it("covers the lines it has text of: not one it ends at the very start of", () => {
    expect(linesOf({ anchor: at(0, 0), focus: at(1, 0) })).toEqual([0, 0]);
    expect(linesOf({ anchor: at(2, 0), focus: at(0, 1) })).toEqual([0, 1]);
    expect(linesOf({ anchor: at(1, 0), focus: at(1, 0) })).toEqual([1, 1]);
  });

  it("counts as in the caret's line, if it has text of that", () => {
    expect(lineAt({ anchor: at(1, 0), focus: at(1, 0) })).toBe(1);
    expect(lineAt({ anchor: at(1, 0), focus: at(2, 0) })).toBe(1);
    expect(lineAt({ anchor: at(1, 0), focus: at(2, 3) })).toBe(2);
    expect(lineAt({ anchor: at(2, 3), focus: at(0, 1) })).toBe(0);
  });

  it("slices out what's selected, lines and all", () => {
    const lines = [L("character", "MAYA"), L("dialogue", "Hello there.")];
    expect(slice(lines, at(0, 2), at(1, 5))).toEqual([L("character", "YA"), L("dialogue", "Hello")]);
  });
});

describe("setElement: Tab, the toolbar, the picker", () => {
  it("changes lines' element, reusing lines already that element", () => {
    const lines = [L("action", "A"), L("dialogue", "B"), L("scene", "C")];
    const r = setElement(lines, 0, 1, "dialogue");
    expect(r.lines).toEqual([L("dialogue", "A"), L("dialogue", "B"), L("scene", "C")]);
    expect(r.lines[1]).toBe(lines[1]);
    expect(setElement(r.lines, 0, 1, "dialogue").lines).toBe(r.lines);
  });

  it("puts brackets round a line that becomes a parenthetical, and takes them off one that stops being one", () => {
    const r = setElement([L("dialogue", "beat")], 0, 0, "parenthetical");
    expect(r.lines).toEqual([L("parenthetical", "(beat)")]);
    expect(r.shift.get(0)).toBe(1);
    const back = setElement(r.lines, 0, 0, "dialogue");
    expect(back.lines).toEqual([L("dialogue", "beat")]);
    expect(back.shift.get(0)).toBe(-1);
    expect(setElement([L("action", "")], 0, 0, "parenthetical").lines).toEqual([L("parenthetical", "()")]);
  });

  it("takes off only brackets that are round all of it", () => {
    const back = (text: string) => setElement([L("parenthetical", text)], 0, 0, "dialogue").lines[0].text;
    expect(back("(beat) and (then)")).toBe("(beat) and (then)");
    expect(back("(quietly (to herself))")).toBe("quietly (to herself)");
  });

  it("Tab goes round the elements in the toolbar's order", () => {
    expect(cycleElement("scene", 1)).toBe("action");
    expect(cycleElement("action", 1)).toBe("character");
    expect(cycleElement("shot", 1)).toBe("scene");
    expect(cycleElement("scene", -1)).toBe("shot");
  });
});

describe("characters", () => {
  it("knows who speaks, without the extension", () => {
    expect(speakerName("maya (V.O.)")).toBe("MAYA");
    expect(speakerName("  Joe ")).toBe("JOE");
  });

  it("(CONT'D) for the same character speaking again in a scene, with no one else in between", () => {
    const lines = [
      L("scene", "INT. A"),
      L("character", "MAYA"),
      L("dialogue", "One."),
      L("action", "She sits."),
      L("character", "Maya (V.O.)"), // 4: the same character
      L("dialogue", "Two."),
      L("character", "JOE"),
      L("dialogue", "Three."),
      L("character", "MAYA"), // 8: Joe spoke in between
      L("dialogue", "Four."),
      L("character", "MAYA (CONT'D)"), // 10: says it already
      L("dialogue", "Five."),
      L("scene", "INT. B"),
      L("character", "MAYA"), // 13: a new scene
      L("dialogue", "Six."),
    ];
    expect([...continuedLines(lines)]).toEqual([4]);
  });
});

describe("reading and writing", () => {
  it("reads lines forgivingly: unknown elements are action, line breaks spaces, junk left out", () => {
    expect(readScript([{ type: "scene", text: "INT. A" }, { type: "poem", text: "x" }, { text: "a\nb" }, "junk", null])).toEqual([
      L("scene", "INT. A"),
      L("action", "x"),
      L("action", "a b"),
    ]);
  });

  it("always has a line to type in", () => {
    expect(readScript(undefined)).toEqual([L("scene", "")]);
    expect(readScript([])).toEqual([L("scene", "")]);
  });

  it("plain text becomes lines of one element, without blank lines or tabs", () => {
    expect(textToLines("One.\r\n\r\n\tTwo.  \n", "dialogue")).toEqual([L("dialogue", "One."), L("dialogue", "    Two.")]);
  });

  it("a soft return, as Pages and PowerPoint copy it, ends a line too, and so does a page", () => {
    expect(textToLines("One.\u2028Two.\vThree.\n\fFour.", "action")).toEqual(["One.", "Two.", "Three.", "Four."].map((t) => L("action", t)));
  });

  it("text from elsewhere goes in with ordinary spaces, for its tabs and its non-breaking ones, and without what can't be seen", () => {
    expect(plainText("a\tb\u00a0c ")).toBe("a    b c ");
    expect(plainText("\ufeffmaga\u00adzine\u200b")).toBe("magazine");
  });

  it("lines become text as they'd read: capitals, brackets, blank lines between elements but not inside a speech", () => {
    const text = linesToText([L("scene", "int. a"), L("action", "Hi."), L("character", "maya"), L("parenthetical", "beat"), L("dialogue", "Yes.")]);
    expect(text).toBe("INT. A\n\nHi.\n\nMAYA\n(beat)\nYes.");
  });

  it("puts two blank lines before a scene heading or a shot, as Final Draft's standard template does; one before anything else", () => {
    expect(spaceBefore("scene", "action")).toBe(2);
    expect(spaceBefore("scene", "transition")).toBe(2);
    expect(spaceBefore("shot", "dialogue")).toBe(2);
    expect(spaceBefore("action", "scene")).toBe(1);
    expect(spaceBefore("character", "action")).toBe(1);
    expect(spaceBefore("transition", "dialogue")).toBe(1);
    expect(spaceBefore("dialogue", "character")).toBe(0);
    expect(spaceBefore("scene", null)).toBe(0);
    expect(linesToText([L("scene", "int. a"), L("action", "Hi."), L("scene", "ext. b")])).toBe("INT. A\n\nHi.\n\n\nEXT. B");
  });

  it("knows a scene heading when it sees one", () => {
    expect(["int. diner", "EXT. ROAD", "est. city", "I/E car", "int./ext. van", "INT HOUSE"].every(looksLikeSceneHeading)).toBe(true);
    expect(["Interesting.", "Ext", "Internal."].some(looksLikeSceneHeading)).toBe(false);
  });

  it("brackets a parenthetical that was typed without them", () => {
    expect(inParens("beat")).toBe("(beat)");
    expect(inParens("(beat)")).toBe("(beat)");
    expect(inParens(" (beat ")).toBe("(beat)");
  });

  it("places each element on the page as the usual screenplay layout does", () => {
    const css = elementStyles(".s");
    expect(css).toContain('.s [data-type="scene"] { margin-left: 0ch; width: calc(60ch + 1px); text-transform: uppercase; }');
    expect(css).toContain('.s [data-type="character"] { margin-left: 22ch; width: calc(38ch + 1px); text-transform: uppercase; }');
    expect(css).toContain('.s [data-type="dialogue"] { margin-left: 10ch; width: calc(35ch + 1px); }');
    // At the right, the pixel to spare is on the other side.
    expect(css).toContain('.s [data-type="transition"] { margin-left: calc(30ch - 1px); width: calc(30ch + 1px); text-align: right; text-transform: uppercase; }');
    expect(elementStyles(".p", true)).toContain('.p [data-type="scene"] { margin-left: 15ch; width: 60ch; }');
    expect(elementStyles(".p", true)).toContain('.p [data-type="more"] { margin-left: 37ch; }');
  });
});

describe("atLeft", () => {
  const T = (text: string) => ({ type: "transition" as const, text });
  const A = (text: string) => ({ type: "action" as const, text });
  it("puts the transition that opens the script at the left margin, whatever it says", () => {
    expect([...atLeft([T("OPEN IN:"), A("Dark."), T("CUT TO:")])]).toEqual([0]);
    expect([...atLeft([A(""), T("Fade up:"), A("Dark.")])]).toEqual([1]);
    expect([...atLeft([T(""), A("Dark.")])]).toEqual([0]);
  });
  it("and FADE IN:, OPEN ON: and the like wherever they are; other transitions stay at the right", () => {
    expect([...atLeft([A("Dark."), T("FADE OUT."), T("FADE IN:"), T("open on:"), T("CUT TO:"), T("FADE TO BLACK.")])]).toEqual([2, 3]);
    expect([...atLeft([A("Dark."), T("CUT TO:")])]).toEqual([]);
  });
});
