import { describe, expect, it, vi } from "vitest";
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

  const rows = (text: string, width: number) => wrap(text, width).map((r) => r.text);

  it("breaks after a dash inside a word, before a number too, but keeps a minus with its number", () => {
    expect(rows("well-known", 6)).toEqual(["well-", "known"]);
    expect(rows("pages 10-12 here", 9)).toEqual(["pages 10-", "12 here"]);
    expect(rows("it's -12 out", 7)).toEqual(["it's", "-12 out"]);
  });

  it("breaks after two hyphens or an ellipsis, and either side of an em dash", () => {
    expect(rows("all of it--that house", 13)).toEqual(["all of it--", "that house"]);
    expect(rows("nearly…then", 8)).toEqual(["nearly…", "then"]);
    expect(rows("the wall—and", 9)).toEqual(["the wall—", "and"]);
    expect(rows("the wall—and", 8)).toEqual(["the wall", "—and"]);
    expect(rows("wait… —what?", 7)).toEqual(["wait… —", "what?"]);
  });

  it("never leaves a closing mark at the start of a line, or an opening one at the end", () => {
    expect(rows("say “you were—” now", 14)).toEqual(["say “you were", "—” now"]);
    expect(rows("say no—! And", 7)).toEqual(["say no", "—! And"]);
    expect(rows("wait…?", 5)).toEqual(["wait…", "?"]); // unless it's all one word, too long for the line
    expect(rows("a well-(known)", 8)).toEqual(["a well-", "(known)"]);
  });

  it("knows other languages' marks, and hyphens of their own", () => {
    expect(rows("il dit «oui…» et", 11)).toEqual(["il dit", "«oui…» et"]);
    expect(rows("sort—«Quoi?»", 8)).toEqual(["sort", "—«Quoi?»"]);
    expect(rows("¡No!¿Por qué?", 7)).toEqual(["¡No!", "¿Por", "qué?"]);
    expect(rows("er sagte„ja“", 10)).toEqual(["er", "sagte„ja“"]);
    expect(rows("épuisé/énervé", 8)).toEqual(["épuisé/", "énervé"]);
    expect(rows("well\u2010known", 6)).toEqual(["well\u2010", "known"]);
    expect(rows("a well\u2011known", 7)).toEqual(["a", "well\u2011kn", "own"]); // one that's there not to break
    expect(rows("it's –12 out", 9)).toEqual(["it's –12", "out"]);
  });

  it("gives Chinese, Japanese and Korean the room they take, and breaks between their characters", () => {
    expect(rows("雨".repeat(40), 60)).toEqual(["雨".repeat(36), "雨".repeat(4)]);
    expect(rows("비가 온다", 7)).toEqual(["비가 온", "다"]);
    expect(rows("She says 你好吗 to him", 14)).toEqual(["She says 你好吗", "to him"]);
    expect(rows("She says 你好吗 to him", 13)).toEqual(["She says 你好", "吗 to him"]);
    expect(rows("我不知道。也许", 7)).toEqual(["我不知", "道。也许"]); // the full stop stays with the word it ends
    expect(rows("他说「你好」", 5)).toEqual(["他说", "「你", "好」"]);
  });

  it("an accent that's a character of its own takes no room", () => {
    expect(rows("cafe\u0301 au lait", 7)).toEqual(["cafe\u0301 au", "lait"]);
  });

  it("breaks a word too long for a line where the line ends", () => {
    expect(wrap("abcdefghij", 4).map((r) => r.text)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("never breaks an emoji in two", () => {
    expect(wrap("😀😀😀", 3).map((r) => r.text)).toEqual(["😀", "😀", "😀"]);
    expect(wrap("😀😀😀", 4).map((r) => r.text)).toEqual(["😀😀", "😀"]);
  });

  it("in Firefox, ends a line where Firefox does: after a slash or “!”, not between two hyphens or before a number", async () => {
    const rows = (w: typeof wrap, text: string) => w(text, 10).map((r) => r.text);
    expect(rows(wrap, "INSIDE INT./EXT.")).toEqual(["INSIDE", "INT./EXT."]);
    expect(rows(wrap, "call 555-0123")).toEqual(["call 555-", "0123"]);
    vi.stubGlobal("CSS", { supports: (setting: string) => setting === "-moz-appearance" });
    vi.resetModules();
    const { wrap: inFirefox } = await import("./paginate");
    vi.unstubAllGlobals();
    expect(rows(inFirefox, "AT INT./EXT.")).toEqual(["AT INT./", "EXT."]);
    expect(rows(inFirefox, "call 555-0123")).toEqual(["call", "555-0123"]);
    expect(rows(inFirefox, "so wait--what")).toEqual(["so wait--", "what"]);
    expect(rows(inFirefox, "so, wait---what")).toEqual(["so,", "wait---", "what"]);
    expect(rows(inFirefox, "oh no no!no!")).toEqual(["oh no no!", "no!"]);
    expect(rows(inFirefox, "it's either/or")).toEqual(["it's", "either/or"]);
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

  it("breaks Chinese at the end of a sentence too, which has no space after it", () => {
    const sentence = `${"雨".repeat(35)}。`; // as wide as the column, 36 characters
    const pages = paginate([...actions(25), L("action", sentence.repeat(8))]); // 49 rows, then 8 more
    expect(texts(pages[0]).slice(-5)).toEqual(["", sentence, sentence, sentence, sentence]);
    expect(texts(pages[1])).toEqual([sentence, sentence, sentence, sentence]);
    expect(pages[1].start).toEqual({ line: 25, at: 4 * 36 });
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

  it("is no slower page for page over a paragraph that goes on for many", () => {
    // (Five thousand sentences: looking at them all at every page took far longer than a test has.)
    const width = 35;
    const pages = paginate([L("character", "MAYA"), L("dialogue", sentences(5000, width)), L("action", sentences(5000, width))]);
    expect(pages.length).toBeGreaterThan(100);
    for (const p of pages) expect(p.rows.length).toBeLessThanOrEqual(PAGE.lines);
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
