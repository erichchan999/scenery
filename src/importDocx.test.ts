import { describe, expect, it } from "vitest";
import { parseDocx, unzip } from "./importDocx";
import { toDocx, zip, crc32 } from "./docx";
import { ImportError } from "./importScript";
import { atLeft, inParens, shown, type ElementType, type ScriptLine } from "./script";
import { sampleScript } from "./sample";
import { emptyTitlePage } from "./model";

const L = (type: ElementType, text: string, style?: string): ScriptLine => (style ? { type, text, style } : { type, text });

/** Lines as they print: capitals and brackets; a transition at the left margin as action (as it comes back). */
const printed = (lines: readonly ScriptLine[]) => {
  const left = atLeft(lines);
  return lines.flatMap((l, i) => (l.text.trim() ? [[left.has(i) ? "action" : l.type, l.type === "parenthetical" ? inParens(l.text) : shown(l)]] : []));
};

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const enc = new TextEncoder();

/** Data deflated, as Word packs it. */
async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Files in a zip, deflated, as Word saves them. */
async function deflatedZip(files: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const packed = await deflate(f.data);
    const head = (sig: number, size: number) => {
      const b = new Uint8Array(size + name.length);
      const v = new DataView(b.buffer);
      v.setUint32(0, sig, true);
      return { b, v };
    };
    const { b: local, v: l } = head(0x04034b50, 30);
    l.setUint16(8, 8, true);
    l.setUint32(14, crc32(f.data), true);
    l.setUint32(18, packed.length, true);
    l.setUint32(22, f.data.length, true);
    l.setUint16(26, name.length, true);
    local.set(name, 30);
    const { b: entry, v: c } = head(0x02014b50, 46);
    c.setUint16(10, 8, true);
    c.setUint32(16, crc32(f.data), true);
    c.setUint32(20, packed.length, true);
    c.setUint32(24, f.data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    entry.set(name, 46);
    parts.push(local, packed);
    central.push(entry);
    offset += local.length + packed.length;
  }
  const size = central.reduce((n, e) => n + e.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const p of [...parts, ...central, end]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** A Word document with these paragraphs (and styles), as Word would save it. */
function docx(body: string, styles = "", settings = ""): Promise<Uint8Array> {
  const file = (name: string, text: string) => ({ name, data: enc.encode(text) });
  return deflatedZip([
    file("[Content_Types].xml", "<Types/>"),
    file(
      "_rels/.rels",
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`),
    file("word/styles.xml", `<w:styles ${W}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${styles}</w:styles>`),
    ...(settings ? [file("word/settings.xml", `<w:settings ${W}>${settings}</w:settings>`)] : []),
  ]);
}

/** A paragraph: its text, its paragraph properties. */
const p = (text: string, pPr = "") => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${text ? `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>` : ""}</w:p>`;
const styled = (style: string, text: string, more = "") => p(text, `<w:pStyle w:val="${style}"/>${more}`);
const style = (id: string, name: string, extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${extra}</w:style>`;
const indent = (left: number) => `<w:ind w:left="${left}"/>`;

describe("unzip", () => {
  it("unpacks stored and deflated files, and only those asked for", async () => {
    const files = [
      { name: "a.xml", data: enc.encode("<a>hello hello hello</a>") },
      { name: "B.txt", data: enc.encode("not this") },
    ];
    for (const z of [zip(files), await deflatedZip(files)]) {
      const out = await unzip(z, (n) => n.endsWith(".xml"));
      expect([...out.keys()]).toEqual(["a.xml"]);
      expect(new TextDecoder().decode(out.get("a.xml"))).toBe("<a>hello hello hello</a>");
    }
  });
});

describe("unzip, of a file made to unpack to more than there's memory for", () => {
  it("stops at the most a document can be, in all", async () => {
    const z = await deflatedZip(["a.xml", "b.xml"].map((name) => ({ name, data: new Uint8Array(60_000) })));
    expect((await unzip(z, () => true, 120_000)).size).toBe(2);
    await expect(unzip(z, () => true, 119_999)).rejects.toThrow("It's too big to be a script.");
  });
});

describe("Word", () => {
  it("gets back the script it exports, title page and all", async () => {
    const page = { ...emptyTitlePage(), credit: "Screenplay by", authors: "Ruth Okafor\nLen Hale", source: "Based on a true story", draft: "First draft\n3 March 2026", contact: "ruth@example.com\n555 0100" };
    const r = await parseDocx(toDocx(sampleScript(), { title: "The Last Fare", page }));
    expect(printed(r.lines)).toEqual(printed(sampleScript()));
    expect(r.title).toBe("THE LAST FARE");
    expect(r.titlePage).toEqual(page);
  });

  it("gets back a script exported without a title page, with its bold, italics and underlining", async () => {
    const lines = [L("scene", "INT. A - DAY"), L("action", "She runs.", "000011110"), L("character", "MAYA"), L("dialogue", "Hi."), L("action", "He waits."), L("character", "MAYA"), L("dialogue", "Again.")];
    const r = await parseDocx(toDocx(lines));
    // The automatic (CONT'D) written into the second MAYA comes off again: the script adds its own.
    expect(r.lines).toEqual([lines[0], { type: "action", text: "She runs.", style: "000011110" }, ...lines.slice(2)]);
    expect(r.titlePage).toEqual(emptyTitlePage());
  });

  it("reads each paragraph by its style's name, a screenplay template's capitals and all", async () => {
    const styles =
      style("Scene", "Scene Heading", "<w:rPr><w:caps/></w:rPr>") +
      style("Char", "Character", "<w:rPr><w:caps/></w:rPr>") +
      style("Dial", "Dialogue") +
      style("Paren", "Parenthetical") +
      style("Trans", "Transition") +
      style("MyDial", "Dialogue 2", '<w:basedOn w:val="Dial"/>') +
      style("Gen", "General");
    const body =
      styled("Scene", "int. kitchen - night") +
      styled("Gen", "Rain on the window.") +
      styled("Char", "maya") +
      styled("Paren", "(quietly)") +
      styled("MyDial", "It's late.") +
      styled("Trans", "CUT TO:");
    const r = await parseDocx(await docx(body, styles));
    expect(r.lines).toEqual([
      L("scene", "INT. KITCHEN - NIGHT"),
      L("action", "Rain on the window."),
      L("character", "MAYA"),
      L("parenthetical", "(quietly)"),
      L("dialogue", "It's late."),
      L("transition", "CUT TO:"),
    ]);
  });

  it("reads a script laid out by hand by how far in each paragraph is set, indents and tabs alike", async () => {
    const body =
      p("EXT. FIELD - DAY") +
      p("Wind in the wheat.") +
      p("TOM", indent(3168)) +
      p("(shouting)", indent(2304)) +
      p("Over here!", indent(1440)) +
      // Set in with tabs from the left margin: 5 tabs of half an inch.
      `<w:p><w:r><w:tab/><w:tab/><w:tab/><w:tab/><w:tab/><w:t>ANNA</w:t></w:r></w:p>` +
      p("Coming.", indent(1440)) +
      p("CUT TO:", '<w:jc w:val="right"/>');
    const r = await parseDocx(await docx(body));
    expect(r.lines).toEqual([
      L("scene", "EXT. FIELD - DAY"),
      L("action", "Wind in the wheat."),
      L("character", "TOM"),
      L("parenthetical", "(shouting)"),
      L("dialogue", "Over here!"),
      L("character", "ANNA"),
      L("dialogue", "Coming."),
      L("transition", "CUT TO:"),
    ]);
  });

  it("reads a plain one by its capitals and places, with or without empty paragraphs between", async () => {
    const want = [L("scene", "INT. A - DAY"), L("action", "A door opens."), L("character", "MAYA"), L("dialogue", "Hello?"), L("action", "Nobody.")];
    const spaced = [p("INT. A - DAY"), p(""), p("A door opens."), p(""), p("MAYA"), p("Hello?"), p(""), p("Nobody.")].join("");
    expect((await parseDocx(await docx(spaced))).lines).toEqual(want);
    const packed = [p("INT. A - DAY"), p("A door opens."), p("MAYA"), p("Hello?"), p("Nobody.")].join("");
    expect((await parseDocx(await docx(packed))).lines).toEqual(want);
    // The empty paragraph Word leaves at the end doesn't make it one with empty paragraphs between.
    expect((await parseDocx(await docx(packed + p("")))).lines).toEqual(want);
  });

  it("reads a plain one by its capitals with centred lines in it (ACT ONE, THE END)", async () => {
    const center = '<w:jc w:val="center"/>';
    const body = [
      p("ACT ONE", center),
      p("INT. A - DAY"),
      p("A door opens."),
      p("MAYA"),
      p("Hello?"),
      p("Nobody."),
      p("END OF ACT ONE", center),
      p("THE END", center),
    ].join("");
    expect((await parseDocx(await docx(body))).lines).toEqual([
      L("action", "ACT ONE"),
      L("scene", "INT. A - DAY"),
      L("action", "A door opens."),
      L("character", "MAYA"),
      L("dialogue", "Hello?"),
      L("action", "Nobody."),
      L("action", "END OF ACT ONE"),
      L("action", "THE END"),
    ]);
  });

  it("keeps a number on its own in the text: Word has page numbers in the header", async () => {
    const body = [p("INT. LAUNCH PAD - DAY"), p("3."), p("2."), p("1."), p("Liftoff.")].join("");
    expect((await parseDocx(await docx(body))).lines.map((l) => l.text)).toEqual(["INT. LAUNCH PAD - DAY", "3.", "2.", "1.", "Liftoff."]);
  });

  it("goes on past a section that doesn't start a new page", async () => {
    const body =
      p("COLD OPEN", '<w:jc w:val="center"/>') +
      p("Wind.", "<w:sectPr/>") +
      p("INT. PATCH - NIGHT") +
      p("Moonlight.", '<w:sectPr><w:type w:val="continuous"/></w:sectPr>');
    const r = await parseDocx(await docx(body));
    expect(r.title).toBe("");
    expect(r.lines.map((l) => l.text)).toEqual(["COLD OPEN", "Wind.", "INT. PATCH - NIGHT", "Moonlight."]);
  });

  it("ends a title page with no page break where the script's action starts", async () => {
    const center = '<w:jc w:val="center"/>';
    const body =
      p("Pumpkin", center) +
      p("", center) +
      p("Written by", center) +
      p("", center) +
      p("Sam Lee", center) +
      p("") +
      p("") +
      p("sam@example.com") +
      p("") +
      p("BLACK SCREEN. A crow calls.") +
      p("INT. PATCH - NIGHT") +
      p("Moonlight.");
    const r = await parseDocx(await docx(body));
    expect(r.title).toBe("Pumpkin");
    expect(r.titlePage).toEqual({ ...emptyTitlePage(), authors: "Sam Lee", contact: "sam@example.com" });
    expect(r.lines).toEqual([L("action", "BLACK SCREEN. A crow calls."), L("scene", "INT. PATCH - NIGHT"), L("action", "Moonlight.")]);
  });

  it("reads a title page on the first page, centred, the contact details at the left", async () => {
    const center = '<w:jc w:val="center"/>';
    const body =
      p("Pumpkin", center) +
      p("", center) +
      p("Written by", center) +
      p("", center) +
      p("Sam Lee", center) +
      `<w:p><w:r><w:t>sam@example.com</w:t><w:br/><w:t>555 0199</w:t></w:r></w:p>` +
      p("INT. PATCH - NIGHT", '<w:pageBreakBefore/>') +
      p("Moonlight.");
    const r = await parseDocx(await docx(body));
    expect(r.title).toBe("Pumpkin");
    expect(r.titlePage).toEqual({ ...emptyTitlePage(), authors: "Sam Lee", contact: "sam@example.com\n555 0199" });
    expect(r.lines).toEqual([L("scene", "INT. PATCH - NIGHT"), L("action", "Moonlight.")]);
  });

  it("leaves out deleted and hidden text, and what's only there on paper", async () => {
    const body =
      p("INT. A - DAY") +
      `<w:p><w:r><w:t xml:space="preserve">She </w:t></w:r><w:del><w:r><w:delText>never </w:delText></w:r></w:del><w:ins><w:r><w:t xml:space="preserve">always </w:t></w:r></w:ins><w:r><w:rPr><w:vanish/></w:rPr><w:t>secret </w:t></w:r><w:r><w:t>knocks.</w:t></w:r></w:p>` +
      p("(MORE)") +
      p("CONTINUED:");
    expect((await parseDocx(await docx(body))).lines).toEqual([L("scene", "INT. A - DAY"), L("action", "She always knocks.")]);
  });

  it("says so when it isn't one it can read", async () => {
    await expect(parseDocx(enc.encode("plain text"))).rejects.toThrow(ImportError);
    await expect(parseDocx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))).rejects.toThrow(/password, or saved by an older Word/);
    await expect(parseDocx(zip([{ name: "x.txt", data: enc.encode("x") }]))).rejects.toThrow("It isn't a Word document.");
    await expect(parseDocx(await docx(p("")))).rejects.toThrow("There's no script in it");
  });
});
