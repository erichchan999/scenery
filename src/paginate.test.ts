import { describe, expect, it } from "vitest";
import { pageAt, paginate, wrap, type Page } from "./paginate";
import { PAGE, type ElementType, type ScriptLine } from "./script";
import { sampleScript } from "./sample";

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });

/** `n` one-row lines of action: with the blank lines between them, 2n - 1 rows. */
const actions = (n: number) => Array.from({ length: n }, (_, i) => L("action", `Line ${i + 1}.`));

/** A paragraph of `n` sentences, each one as wide as the column allows, so each fills a row. */
const sentences = (n: number, width: number) =>
  Array.from({ length: n }, (_, i) => `${`Line ${i + 1} `.padEnd(width - 2, "x")}.`).join(" ");

const texts = (p: Page) => p.rows.map((r) => r.text);
const kinds = (p: Page) => p.rows.map((r) => r.kind);

describe("wrap", () => {
  it("fills each line with as many words as fit, spaces hanging at the end", () => {
    expect(wrap("one two three four", 9)).toEqual([
      { text: "one two", at: 0 },
      { text: "three", at: 8 },
      { text: "four", at: 14 },
    ]);
  });

  it("breaks after a dash inside a word, but not before a number", () => {
    expect(wrap("well-known", 6).map((r) => r.text)).toEqual(["well-", "known"]);
    expect(wrap("pages 10-12 here", 9).map((r) => r.text)).toEqual(["pages", "10-12", "here"]);
  });

  it("breaks a word too long for a line where the line ends", () => {
    expect(wrap("abcdefghij", 4).map((r) => r.text)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("never breaks an emoji in two", () => {
    expect(wrap("😀😀😀", 3).map((r) => r.text)).toEqual(["😀", "😀", "😀"]);
    expect(wrap("😀😀😀", 4).map((r) => r.text)).toEqual(["😀😀", "😀"]);
  });

  it("an empty text is one empty line", () => {
    expect(wrap("", 10)).toEqual([{ text: "", at: 0 }]);
  });
});

describe("paginate", () => {
  it("an empty script has no pages", () => {
    expect(paginate([L("scene", ""), L("action", "  ")])).toEqual([]);
  });

  it("lays out elements as printed: capitals, brackets, a blank line between them except inside a speech", () => {
    const [page] = paginate([
      L("scene", "int. diner - night"),
      L("action", "Rain."),
      L("character", "maya"),
      L("parenthetical", "quietly"),
      L("dialogue", "Hello."),
      L("transition", "cut to:"),
    ]);
    expect(texts(page)).toEqual(["INT. DINER - NIGHT", "", "Rain.", "", "MAYA", "(quietly)", "Hello.", "", "CUT TO:"]);
    expect(kinds(page)).toEqual(["scene", "blank", "action", "blank", "character", "parenthetical", "dialogue", "blank", "transition"]);
    expect(page.start).toEqual({ line: 0, at: 0 });
  });

  it("leaves out empty lines, and writes in the automatic (CONT'D)", () => {
    const [page] = paginate([L("character", "MAYA"), L("dialogue", "One."), L("action", ""), L("action", "Beat."), L("character", "MAYA"), L("dialogue", "Two.")]);
    expect(texts(page)).toEqual(["MAYA", "One.", "", "Beat.", "", "MAYA (CONT'D)", "Two."]);
  });

  it("as on screen, gives an empty line its row and the space before it", () => {
    const lines = [L("action", "One."), L("action", ""), L("character", "MAYA"), L("dialogue", " "), L("action", "Two.")];
    expect(texts(paginate(lines)[0])).toEqual(["One.", "", "MAYA", "", "Two."]);
    const [page] = paginate(lines, { emptyLines: true });
    expect(texts(page)).toEqual(["One.", "", "", "", "MAYA", "", "", "Two."]);
    expect(page.rows.map((r) => r.line)).toEqual([0, 1, 1, 2, 2, 3, 4, 4]);
    // A full page with empty lines in it goes over to the next sooner.
    const full = actions(27);
    expect(paginate(full, { emptyLines: true })).toHaveLength(1);
    expect(paginate([...full.slice(0, 10), L("action", ""), ...full.slice(10)], { emptyLines: true })).toHaveLength(2);
  });

  it("fits 54 lines on a page", () => {
    const pages = paginate(actions(28)); // 55 rows
    expect(pages).toHaveLength(2);
    expect(pages[0].rows).toHaveLength(PAGE.lines - 1); // the blank line before line 28 doesn't fit either
    expect(texts(pages[1])).toEqual(["Line 28."]); // no blank line at the top of a page
    expect(pages[1].start).toEqual({ line: 27, at: 0 });
  });

  it("never leaves a scene heading at the bottom of a page", () => {
    const lines = [...actions(26), L("scene", "INT. ROOM"), L("action", "Something.")]; // the heading would be rows 52-53
    const pages = paginate(lines);
    expect(pages).toHaveLength(2);
    expect(texts(pages[0]).at(-1)).toBe("Line 26.");
    expect(texts(pages[1])).toEqual(["INT. ROOM", "", "Something."]);
  });

  it("nor a heading whose action or speech won't break, nor one over another heading", () => {
    const long = `${"word ".repeat(60).trim()}.`; // one sentence of 5 lines, or of 9 in dialogue
    const under = [[L("action", long)], [L("character", "MAYA"), L("dialogue", long)], [L("shot", "CLOSE ON"), L("action", "Go. Now.")]];
    for (const after of under) {
      for (let n = 18; n <= 27; n++) {
        const lines = [...actions(n), L("scene", "INT. ROOM"), ...after];
        const pages = paginate(lines);
        for (const p of pages) expect(["scene", "shot"], `after ${n} lines`).not.toContain(kinds(p).at(-1));
        // Every line's still there, in order.
        expect([...new Set(pages.flatMap((p) => p.rows.map((r) => r.line)))]).toEqual(lines.map((_, i) => i));
      }
    }
  });

  it("a heading over something longer than a page doesn't get a page to itself", () => {
    const pages = paginate([...actions(5), L("scene", "INT. ROOM"), L("action", "word ".repeat(800).trim())]);
    expect(kinds(pages[0]).at(-1)).toBe("scene");
    expect(pages[1].start).toEqual({ line: 6, at: 0 });
  });

  it("breaks action at the end of a sentence, at least two lines on each page", () => {
    const lines = [...actions(25), L("action", sentences(8, 60))]; // 49 rows, then 8 more
    const pages = paginate(lines);
    expect(pages).toHaveLength(2);
    expect(pages[0].rows).toHaveLength(PAGE.lines);
    expect(texts(pages[0]).at(-1)?.startsWith("Line 4 ")).toBe(true);
    expect(texts(pages[1])[0].startsWith("Line 5 ")).toBe(true);
    expect(pages[1].start).toEqual({ line: 25, at: lines[25].text.indexOf("Line 5 ") });
  });

  it("moves action that can't break well to the next page whole", () => {
    const lines = [...actions(26), L("action", sentences(3, 60))]; // 51 rows: room for 2 of its 3 lines, leaving 1
    const pages = paginate(lines);
    expect(texts(pages[0]).at(-1)).toBe("Line 26.");
    expect(pages[1].rows).toHaveLength(3);
  });

  it("keeps a character's name with what they say", () => {
    const lines = [...actions(26), L("character", "MAYA"), L("dialogue", sentences(2, 35))]; // room for the name and one line
    const pages = paginate(lines);
    expect(texts(pages[0]).at(-1)).toBe("Line 26.");
    expect(kinds(pages[1])).toEqual(["character", "dialogue", "dialogue"]);
  });

  it("breaks a long speech inside its dialogue, with (MORE) and (CONT'D)", () => {
    const lines = [...actions(25), L("character", "maya"), L("dialogue", sentences(10, 35))];
    const pages = paginate(lines);
    expect(pages).toHaveLength(2);
    expect(texts(pages[0]).slice(-4)).toEqual(["MAYA", expect.stringMatching(/^Line 1 /), expect.stringMatching(/^Line 2 /), "(MORE)"]);
    expect(kinds(pages[0]).at(-1)).toBe("more");
    expect(pages[0].rows).toHaveLength(PAGE.lines);
    expect(texts(pages[1])[0]).toBe("MAYA (CONT'D)");
    expect(texts(pages[1])[1]).toMatch(/^Line 3 /);
    expect(pages[1].rows).toHaveLength(9);
    expect(pages[1].start).toEqual({ line: 26, at: lines[26].text.indexOf("Line 3 ") });
    expect(pageAt(pages, 26, pages[1].start.at - 1)).toBe(0);
    expect(pageAt(pages, 26, pages[1].start.at)).toBe(1);
  });

  it("doesn't add a second (CONT'D) to a name that has one", () => {
    const lines = [...actions(23), L("character", "MAYA"), L("dialogue", "Hi."), L("character", "MAYA"), L("dialogue", sentences(10, 35))];
    const pages = paginate(lines);
    const names = pages.flatMap((p) => p.rows.filter((r) => r.kind === "character").map((r) => r.text));
    expect(names).toEqual(["MAYA", "MAYA (CONT'D)", "MAYA (CONT'D)"]);
  });

  it("breaks a speech longer than a page where the page ends", () => {
    const pages = paginate([L("character", "MAYA"), L("dialogue", "word ".repeat(600))]);
    expect(pages.length).toBeGreaterThan(1);
    for (const p of pages) expect(p.rows.length).toBeLessThanOrEqual(PAGE.lines);
    expect(texts(pages[0]).at(-1)).toBe("(MORE)");
    expect(texts(pages[1])[0]).toBe("MAYA (CONT'D)");
  });

  it("finds the page a line is on", () => {
    const pages = paginate(actions(60));
    expect(pageAt(pages, 0)).toBe(0);
    expect(pageAt(pages, 26)).toBe(0);
    expect(pageAt(pages, 27)).toBe(1);
    expect(pageAt(pages, 59)).toBe(2);
  });

  it("leaves two blank lines before a scene heading, one after it, and none at the top of a page", () => {
    const pages = paginate([L("scene", "INT. A - DAY"), L("action", "Rain."), L("scene", "EXT. B - NIGHT"), L("action", "Wind.")]);
    expect(kinds(pages[0])).toEqual(["scene", "blank", "action", "blank", "blank", "scene", "blank", "action"]);
    // A heading that starts a page has nothing above it.
    const full = paginate([...actions(26), L("action", "One more."), L("scene", "INT. C - DAY"), L("action", "Quiet.")]);
    expect(texts(full[1])[0]).toBe("INT. C - DAY");
  });

  it("lays out the sample script on a few pages, none over full", () => {
    const pages = paginate(sampleScript());
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const p of pages) expect(p.rows.length).toBeLessThanOrEqual(PAGE.lines);
  });
});
