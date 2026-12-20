// The script as a Word document (.docx), for File → Export: each element a
// paragraph of its own style, laid out as the page prints it (Courier 12pt
// on US Letter, each element in its place, blank lines before as the
// script has them), bold, italic and underlined text as it's marked, the
// title page first if it's shown, and page numbers top right from page 2.
// Word wraps the text and breaks the pages itself, so there are no (MORE)s;
// the automatic (CONT'D)s are written in, as they print.
//
// A .docx is a zip of XML files: it's put together here by hand (stored,
// not compressed), so nothing has to be loaded to do it.

import { BOLD, CONTINUED, ELEMENT, ELEMENTS, ITALIC, PAGE, UNDERLINE, atLeft, continuedLines, isBlank, printed, runsOf, spaceBefore, trimMarked, type ElementType, type Script } from "./script";
import { TITLE_ROW, titlePageText } from "./titlePage";
import { withFront, type Front } from "./exportScript";

// ---------- Zip ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** The CRC-32 a zip keeps of each file in it. */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Files in a zip, stored as they are. */
export function zip(files: { name: string; data: Uint8Array }[], when = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2);
  const date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;
    const local = new Uint8Array(30 + name.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true); // names in UTF-8
    l.setUint16(8, 0, true); // stored
    l.setUint16(10, time, true);
    l.setUint16(12, date, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, size, true);
    l.setUint32(22, size, true);
    l.setUint16(26, name.length, true);
    local.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const c = new DataView(entry.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, size, true);
    c.setUint32(24, size, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    entry.set(name, 46);
    parts.push(local, f.data);
    central.push(entry);
    offset += local.length + size;
  }
  const centralSize = central.reduce((n, e) => n + e.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, centralSize, true);
  e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + end.length);
  let at = 0;
  for (const p of [...parts, ...central, end]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---------- The document ----------

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Text safe inside XML, without the control characters it can't hold. */
const xml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Twentieths of a point: a character across is a tenth of an inch (144), a line down a sixth (240). */
const CHAR = 144;
const LINE = 240;

const STYLE_ID: Record<ElementType, string> = {
  scene: "SceneHeading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  shot: "Shot",
};

/** The elements that go over to the next page with what follows them, rather than end a page. */
const KEEP_WITH_NEXT = new Set<ElementType>(["scene", "shot", "character", "parenthetical"]);

function styles(): string {
  const element = (type: ElementType) => {
    const e = ELEMENT[type];
    const left = (e.left - PAGE.left) * CHAR;
    const right = (PAGE.right - e.left - e.width) * CHAR;
    return (
      `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${STYLE_ID[type]}"><w:name w:val="${e.name === "Scene" ? "Scene Heading" : e.name}"/><w:basedOn w:val="Normal"/><w:qFormat/>` +
      `<w:pPr>${KEEP_WITH_NEXT.has(type) ? "<w:keepNext/>" : ""}<w:ind w:left="${left}" w:right="${Math.max(0, right)}"/>${e.right ? '<w:jc w:val="right"/>' : ""}</w:pPr></w:style>`
    );
  };
  return (
    XML_HEAD +
    `<w:styles xmlns:w="${W}">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:eastAsia="Courier New" w:cs="Courier New"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="${LINE}" w:lineRule="exact"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    ELEMENTS.map(element).join("") +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="TitlePage"><w:name w:val="Title Page"/><w:basedOn w:val="Normal"/></w:style>` +
    `</w:styles>`
  );
}

/** A paragraph: its style, the lines of space before it, how it's aligned (on the title page), its runs. */
function paragraph(style: string, runs: { text: string; mark: number }[], before = 0, align?: "left" | "center" | "right"): string {
  const pPr =
    `<w:pStyle w:val="${style}"/>` +
    (before ? `<w:spacing w:before="${before * LINE}"/>` : "") +
    (align ? `<w:jc w:val="${align}"/>` : "");
  const body = runs
    .filter((r) => r.text)
    .map((r) => {
      const rPr = (r.mark & BOLD ? "<w:b/>" : "") + (r.mark & ITALIC ? "<w:i/>" : "") + (r.mark & UNDERLINE ? '<w:u w:val="single"/>' : "");
      return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(r.text)}</w:t></w:r>`;
    })
    .join("");
  return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
}

/** The page: US Letter, 1in all round but 1.5in on the left; the page number half an inch from the top. */
const PAGE_SIZE = `<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160" w:header="720" w:footer="720" w:gutter="0"/>`;

/** The title page: the title a third of the way down with who wrote it, the draft and contact details at the bottom. */
function titlePageParagraphs(front: Front): string[] {
  const t = titlePageText(front.title, front.page);
  const plain = (text: string) => [{ text, mark: 0 }];
  const out: string[] = [];
  const top = TITLE_ROW - PAGE.top;
  t.middle.forEach((l, i) => out.push(paragraph("TitlePage", plain(l), i === 0 ? top : 0, "center")));
  const bottom: [string, "left" | "right"][] = [
    ...t.draft.map((l): [string, "right"] => [l, "right"]),
    ...(t.draft.length && t.contact.length ? [["", "left"] as [string, "left"]] : []),
    ...t.contact.map((l): [string, "left"] => [l, "left"]),
  ];
  const gap = Math.max(1, PAGE.lines - top - t.middle.length - bottom.length);
  bottom.forEach(([l, a], i) => out.push(paragraph("TitlePage", plain(l), i === 0 ? gap : 0, a)));
  return out;
}

function documentXml(lines: Script, front?: Front): string {
  const continued = continuedLines(lines);
  const left = atLeft(lines);
  const body: string[] = [];
  const titled = withFront(front);
  if (titled) {
    // The title page is a section of its own: no page number on it, and the script's pages count from 1.
    // The break goes in its last paragraph: a paragraph of its own would be a line more than the page has.
    const page = titlePageParagraphs(front);
    page[page.length - 1] = page[page.length - 1].replace("</w:pPr>", `<w:sectPr>${PAGE_SIZE}</w:sectPr></w:pPr>`);
    body.push(...page);
  }
  let previous: ElementType | null = null;
  lines.forEach((line, i) => {
    if (isBlank(line)) return;
    const t = line.type === "parenthetical" ? printed(line) : trimMarked(printed(line));
    const runs = runsOf(t.text, t.style);
    if (line.type === "character" && continued.has(i)) runs.push({ text: ` ${CONTINUED}`, mark: 0 });
    // A transition at the left margin, where action goes, is laid out as action.
    const style = left.has(i) ? "Action" : STYLE_ID[line.type];
    body.push(paragraph(style, runs, spaceBefore(line.type, previous)));
    previous = line.type;
  });
  if (previous === null) body.push(paragraph("Action", []));
  const sect =
    `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/>${PAGE_SIZE}` +
    `${titled ? '<w:pgNumType w:start="1"/>' : ""}<w:titlePg/></w:sectPr>`;
  return XML_HEAD + `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body.join("")}${sect}</w:body></w:document>`;
}

/** The page number, top right, with a full stop after it, as scripts have it (the first page has none: see titlePg). */
const HEADER =
  XML_HEAD +
  `<w:hdr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr=" PAGE "><w:r><w:t>2</w:t></w:r></w:fldSimple><w:r><w:t>.</w:t></w:r></w:p></w:hdr>`;

const CONTENT_TYPES =
  XML_HEAD +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
  "</Types>";

const PACKAGE_RELS =
  XML_HEAD +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  "</Relationships>";

const DOCUMENT_RELS =
  XML_HEAD +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
  "</Relationships>";

/** The script (and its title page, if there's one to write) as a .docx file. */
export function toDocx(lines: Script, front?: Front, when?: Date): Uint8Array {
  const enc = new TextEncoder();
  const file = (name: string, text: string) => ({ name, data: enc.encode(text) });
  return zip(
    [
      file("[Content_Types].xml", CONTENT_TYPES),
      file("_rels/.rels", PACKAGE_RELS),
      file("word/document.xml", documentXml(lines, front)),
      file("word/styles.xml", styles()),
      file("word/_rels/document.xml.rels", DOCUMENT_RELS),
      file("word/header1.xml", HEADER),
    ],
    when,
  );
}
