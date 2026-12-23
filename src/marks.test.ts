import { describe, expect, it } from "vitest";
import { BOLD, ITALIC, UNDERLINE, allMarked, joinWithPrevious, lineOf, markText, readScript, replace, setElement, slice, splitLine, type ScriptLine } from "./script";
import { paginate } from "./paginate";
import { toFdx, toFountain } from "./exportScript";
import { parseFountain } from "./importScript";
import { crc32, toDocx } from "./docx";
import { emptyTitlePage } from "./model";

const at = (line: number, offset: number) => ({ line, offset });

describe("bold, italic and underline", () => {
  const lines: ScriptLine[] = [lineOf("action", "She runs."), lineOf("dialogue", "Never again.")];

  it("marks the text selected, and unmarks it if it all is; the same lines if nothing changes", () => {
    const bold = markText(lines, at(0, 4), at(0, 8), BOLD, true);
    expect(bold[0]).toEqual({ type: "action", text: "She runs.", style: "000011110" });
    expect(bold[1]).toBe(lines[1]);
    expect(allMarked(bold, at(0, 4), at(0, 8), BOLD)).toBe(true);
    expect(allMarked(bold, at(0, 3), at(0, 8), BOLD)).toBe(false);
    const both = markText(bold, at(0, 0), at(1, 5), ITALIC, true);
    expect(both[0].style).toBe("222233332");
    expect(both[1].style).toBe("222220000000");
    // All plain again: the marks are left out.
    expect(markText(markText(both, at(0, 0), at(1, 12), ITALIC, false), at(0, 0), at(0, 9), BOLD, false)[0]).toEqual({ type: "action", text: "She runs." });
    expect(markText(lines, at(0, 2), at(0, 2), BOLD, true)).toBe(lines);
  });

  it("keeps the marks through typing, Enter, Backspace, a change of element and copying", () => {
    const marked = [lineOf("action", "She runs.", "000011110"), lines[1]];
    // Typed after bold text, it's bold; said otherwise, it isn't.
    expect(replace(marked, at(0, 8), at(0, 8), "!").lines[0].style).toBe("0000111110");
    expect(replace(marked, at(0, 8), at(0, 8), "!", 0).lines[0].style).toBe("0000111100");
    const split = splitLine(marked, at(0, 6));
    expect(split.lines.slice(0, 2)).toEqual([
      { type: "action", text: "She ru", style: "000011" },
      { type: "action", text: "ns.", style: "110" },
    ]);
    expect(joinWithPrevious(split.lines, 1)?.lines[0]).toEqual(marked[0]);
    expect(setElement(marked, 0, 0, "parenthetical").lines[0].style).toBe("00000111100");
    expect(slice(marked, at(0, 4), at(1, 5))).toEqual([{ type: "action", text: "runs.", style: "11110" }, { type: "dialogue", text: "Never" }]);
    expect(replace(lines, at(1, 0), at(1, 5), slice(marked, at(0, 4), at(0, 8))).lines[1]).toEqual({ type: "dialogue", text: "runs again.", style: "11110000000" });
    expect(readScript([{ type: "action", text: "Hi", style: "4x" }, { type: "action", text: "Hi", style: "40" }])).toEqual([
      { type: "action", text: "Hi" },
      { type: "action", text: "Hi", style: "40" },
    ]);
  });

  it("prints, and goes to Final Draft and Fountain, marked", () => {
    const marked = [lineOf("action", "She runs. Fast", "00001111000000"), lineOf("character", "maya"), lineOf("parenthetical", "quietly", "4444444")];
    const rows = paginate(marked)[0].rows;
    expect(rows[0]).toEqual({ kind: "action", text: "She runs. Fast", line: 0, style: "00001111000000" });
    expect(paginate([lineOf("scene", "groß haus", "000001111")])[0].rows[0]).toMatchObject({ text: "GROSS HAUS", style: "0000001111" });
    expect(rows.find((r) => r.kind === "parenthetical")).toEqual({ kind: "parenthetical", text: "(quietly)", line: 2, style: "044444440" });
    expect(toFdx(marked)).toContain('<Text>She </Text>\n      <Text Style="Bold">runs</Text>\n      <Text>. Fast</Text>');
    expect(toFdx(marked)).toContain('<Text Style="Underline">quietly</Text>');
    const f = toFountain([lineOf("action", "She *runs* fast", "000033333300000")]);
    expect(f).toBe("She ***\\*runs\\**** fast\n");
    expect(parseFountain(f).lines).toEqual([{ type: "action", text: "She *runs* fast", style: "000033333300000" }]);
    expect(parseFountain("She _**runs**_ fast.").lines).toEqual([{ type: "action", text: "She runs fast.", style: "00005555000000" }]);
    expect(BOLD | UNDERLINE).toBe(5);
  });
});

describe("Word", () => {
  it("keeps each file's CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("is a zip of the document's parts, the script's elements in it as paragraphs of their styles", () => {
    const data = toDocx([lineOf("scene", "int. bus - night"), lineOf("action", "Rain.", "11110")], { title: "The Last Fare", page: emptyTitlePage(), always: true }, new Date(2026, 0, 1));
    const text = new TextDecoder().decode(data);
    expect(text.startsWith("PK\u0003\u0004")).toBe(true);
    for (const part of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels", "word/header1.xml"]) expect(text).toContain(part);
    expect(text).toContain('<w:pStyle w:val="SceneHeading"/></w:pPr><w:r><w:t xml:space="preserve">INT. BUS - NIGHT</w:t></w:r>');
    expect(text).toContain('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Rain</w:t></w:r>');
    // The title page first, a section of its own.
    expect(text).toContain("THE LAST FARE");
    expect(text).toContain('<w:pgNumType w:start="1"/>');
  });

  it("ends the title page's section in its last paragraph: one of its own would be a line too many, a blank page", () => {
    const page = { ...emptyTitlePage(), authors: "Ruth Okafor", contact: "ruth@example.com" };
    const text = new TextDecoder().decode(toDocx([lineOf("action", "Rain.")], { title: "The Last Fare", page, always: true }));
    expect(text).toMatch(/<w:jc w:val="left"\/><w:sectPr>[^]*?<\/w:sectPr><\/w:pPr><w:r><w:t xml:space="preserve">ruth@example\.com<\/w:t>/);
    expect(text).not.toContain("<w:p><w:pPr><w:sectPr>");
  });
});
