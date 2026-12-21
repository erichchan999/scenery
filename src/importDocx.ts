// Reading a Word document (.docx) into the Script tab: a script written in
// Word (with a screenplay template's styles, or set out by hand with indents
// and tabs), or saved as Word by another program, Scenery included. See
// SCOPE.md, "Importing a script".
//
// A .docx is a zip of XML files: the paragraphs are in word/document.xml,
// what their styles are called and how they're set in, in word/styles.xml.
// Each paragraph comes in as one line of the script, its element known by
//   - its style's name ("Scene Heading", "Dialogue"...), as Word's
//     screenplay templates, Scenery's own export and most others name them;
//   - else how far in it's set, if the document is laid out by hand, as
//     text laid out as a screenplay is read (importScript.ts);
//   - else its capitals and its place, as Fountain reads a line.
// A title page is the first page, if the script starts on a page after it;
// else what comes before the first scene heading, with a credit among it.

import {
  CREDIT,
  ImportError,
  SHOT_START,
  finish,
  grouped,
  isCaps,
  isCue,
  pageFromGroups,
  parseXml,
  push,
  tidy,
  type Group,
  type Imported,
  type XNode,
} from "./importScript";
import { BOLD, ITALIC, UNDERLINE, looksLikeSceneHeading, type ElementType, type ScriptLine } from "./script";
import { emptyTitlePage, type TitlePage } from "./model";

// ---------- The zip ----------

const NOT_WORD = "It isn't a Word document.";

/** A zip's files whose names `wanted` asks for, unpacked; by their names in lower case. */
export async function unzip(bytes: Uint8Array, wanted: (name: string) => boolean): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end of its directory: the last thing in it, but for a comment of up to 64K.
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ImportError(NOT_WORD);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names = new TextDecoder();
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new ImportError(NOT_WORD);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength)).toLowerCase();
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!wanted(name)) continue;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new ImportError(NOT_WORD);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, await inflate(data));
    else throw new ImportError("It's packed in a way Scenery can't unpack. Open it in Word and save it again.");
  }
  return out;
}

/** Deflated data unpacked, by the browser. */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A zip, as a .docx is. */
export const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

/** An old Word file (.doc), or a .docx locked with a password: both are kept another way. */
const isOldWord = (bytes: Uint8Array) => bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;

// ---------- Its XML ----------

/** An element's name without its namespace's prefix: "w:p" → "p". */
const local = (name: string) => name.slice(name.indexOf(":") + 1);

const kids = (n: XNode | undefined, name: string): XNode[] =>
  n ? n.children.filter((c): c is XNode => typeof c !== "string" && local(c.name) === name) : [];

const kid = (n: XNode | undefined, name: string): XNode | undefined => kids(n, name)[0];

function attr(n: XNode | undefined, name: string): string | undefined {
  if (!n) return undefined;
  for (const k in n.attrs) if (local(k) === name) return n.attrs[k];
  return undefined;
}

function findDeep(n: XNode, name: string): XNode | undefined {
  for (const c of n.children) {
    if (typeof c === "string") continue;
    if (local(c.name) === name) return c;
    const inner = findDeep(c, name);
    if (inner) return inner;
  }
  return undefined;
}

/** A switch such as <w:b/> (on) or <w:b w:val="0"/> (off); undefined if it isn't there. */
const onOff = (n: XNode | undefined) => (n ? !/^(?:0|false|off)$/i.test(attr(n, "val") ?? "") : undefined);

/** A whole number of twentieths of a point; undefined if there isn't one. */
function twips(v: string | undefined): number | undefined {
  return v !== undefined && /^-?\d+$/.test(v.trim()) ? Number(v) : undefined;
}

// ---------- Styles ----------

interface RunLook {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  caps?: boolean;
  hidden?: boolean;
}

type Align = "left" | "center" | "right";

interface ParaLook {
  left?: number;
  firstLine?: number;
  align?: Align;
  tabs?: number[];
}

interface Style {
  name: string;
  basedOn?: string;
  para: ParaLook;
  run: RunLook;
}

function runLook(rPr: XNode | undefined): RunLook {
  const u = kid(rPr, "u");
  return {
    bold: onOff(kid(rPr, "b")),
    italic: onOff(kid(rPr, "i")),
    underline: u ? (attr(u, "val") ?? "single") !== "none" : undefined,
    caps: onOff(kid(rPr, "caps")),
    hidden: onOff(kid(rPr, "vanish")),
  };
}

function paraLook(pPr: XNode | undefined): ParaLook {
  const ind = kid(pPr, "ind");
  const hanging = twips(attr(ind, "hanging"));
  const jc = attr(kid(pPr, "jc"), "val");
  const tabs = kids(kid(pPr, "tabs"), "tab")
    .filter((t) => attr(t, "val") !== "clear")
    .map((t) => twips(attr(t, "pos")))
    .filter((p): p is number => p !== undefined);
  return {
    left: twips(attr(ind, "left") ?? attr(ind, "start")),
    firstLine: hanging !== undefined ? -hanging : twips(attr(ind, "firstLine")),
    align: jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : jc ? "left" : undefined,
    tabs: tabs.length ? tabs : undefined,
  };
}

/** What a paragraph style's name says it is: "Scene Heading", "Dialogue"... */
const STYLE_NAMES: [RegExp, ElementType][] = [
  [/scene ?heading|slug ?line|^scene$/, "scene"],
  [/parenthetical|^paren\b/, "parenthetical"],
  [/dialog|lyric/, "dialogue"],
  [/character|^char\b|speaker/, "character"],
  [/transition/, "transition"],
  [/\bshot\b/, "shot"],
  [/\baction\b|\bgeneral\b|\bdescription\b/, "action"],
];

class Styles {
  private byId = new Map<string, Style>();
  /** The paragraph style a paragraph has when it names none. */
  readonly normal?: string;

  constructor(root: XNode | undefined) {
    let normal: string | undefined;
    for (const s of root ? kids(findDeep(root, "styles") ?? root, "style") : []) {
      const id = attr(s, "styleId");
      if (!id) continue;
      this.byId.set(id, {
        name: attr(kid(s, "name"), "val") ?? id,
        basedOn: attr(kid(s, "basedOn"), "val"),
        para: paraLook(kid(s, "pPr")),
        run: runLook(kid(s, "rPr")),
      });
      if (attr(s, "type") === "paragraph" && /^(?:1|true|on)$/i.test(attr(s, "default") ?? "")) normal = id;
    }
    this.normal = normal;
  }

  /** The style and those it's based on, nearest first. */
  private chain(id: string | undefined): Style[] {
    const out: Style[] = [];
    for (let s = id ? this.byId.get(id) : undefined; s && out.length < 20 && !out.includes(s); s = s.basedOn ? this.byId.get(s.basedOn) : undefined) out.push(s);
    return out;
  }

  para<K extends keyof ParaLook>(id: string | undefined, k: K): ParaLook[K] {
    return this.chain(id).find((s) => s.para[k] !== undefined)?.para[k];
  }

  run<K extends keyof RunLook>(id: string | undefined, k: K): RunLook[K] {
    return this.chain(id).find((s) => s.run[k] !== undefined)?.run[k];
  }

  /** The element a paragraph style is, by its name or the name of one it's based on. */
  element(id: string | undefined): ElementType | undefined {
    for (const s of this.chain(id)) {
      const name = s.name
        .toLowerCase()
        .replace(/[^a-z]+/g, " ")
        .trim();
      const hit = STYLE_NAMES.find(([re]) => re.test(name));
      if (hit) return hit[1];
    }
    return undefined;
  }
}

// ---------- Paragraphs ----------

/** Twentieths of a point: a character of Courier 12pt across (a tenth of an inch). */
const CHAR = 144;

interface Para {
  /** Its text, line breaks and all; its marks, a digit a character (see ScriptLine). */
  text: string;
  style: string;
  /** Its element, by its style's name. */
  type?: ElementType;
  /** How far in its text starts, in characters (tenths of an inch). */
  indent: number;
  align: Align;
  /** It starts a page: after a page break, or where a section of the document ended. */
  newPage: boolean;
  /** It has space before it, apart from the paragraph before. */
  spaced: boolean;
}

/** Where things can be inside a paragraph, around its runs: links, tracked insertions, fields... */
const AROUND_RUNS = new Set(["hyperlink", "ins", "moveTo", "smartTag", "fldSimple", "customXml", "sdt", "sdtContent", "bdo", "dir"]);

/** Where paragraphs can be inside the body: tables, content controls, tracked insertions... */
const AROUND_PARAGRAPHS = new Set(["tbl", "tr", "tc", "sdt", "sdtContent", "customXml", "ins", "moveTo"]);

function paragraphs(body: XNode, styles: Styles, defaultTab: number): Para[] {
  const out: Para[] = [];
  // Where each section of the document ends (its last paragraph), and each one's settings, in order.
  const ends: number[] = [];
  const sections: XNode[] = [];
  let pageNext = false;
  const walk = (n: XNode) => {
    for (const c of n.children) {
      if (typeof c === "string") continue;
      const name = local(c.name);
      if (name === "p") {
        const p = paragraph(c, styles, defaultTab);
        p.para.newPage ||= pageNext;
        pageNext = p.pageAfter;
        const sect = kid(kid(c, "pPr"), "sectPr");
        if (sect) {
          ends.push(out.length);
          sections.push(sect);
        }
        out.push(p.para);
      } else if (name === "sectPr") sections.push(c); // the last section's, at the end of the body
      else if (AROUND_PARAGRAPHS.has(name)) walk(c);
    }
  };
  walk(body);
  // A section starts a new page, unless it says it goes on from the one before (continuous, or in the next column).
  ends.forEach((at, i) => {
    const type = attr(kid(sections[i + 1], "type"), "val");
    if (type !== "continuous" && type !== "nextColumn" && at + 1 < out.length) out[at + 1].newPage = true;
  });
  return out;
}

function paragraph(p: XNode, styles: Styles, defaultTab: number): { para: Para; pageAfter: boolean } {
  const pPr = kid(p, "pPr");
  const styleId = attr(kid(pPr, "pStyle"), "val") ?? styles.normal;
  const own = paraLook(pPr);
  let text = "";
  let style = "";
  let pageBefore = onOff(kid(pPr, "pageBreakBefore")) ?? false;
  let pageAfter = false;

  const add = (t: string, mark: number) => {
    text += t;
    style += String(mark).repeat(t.length);
  };
  const run = (r: XNode) => {
    const rPr = kid(r, "rPr");
    const direct = runLook(rPr);
    const charStyle = attr(kid(rPr, "rStyle"), "val");
    // Capitals and hidden text as the paragraph's style has them too; bold, italic and underline only as marked on the text.
    const caps = direct.caps ?? styles.run(charStyle, "caps") ?? styles.run(styleId, "caps") ?? false;
    if (direct.hidden ?? styles.run(charStyle, "hidden") ?? styles.run(styleId, "hidden")) return;
    const mark =
      ((direct.bold ?? styles.run(charStyle, "bold")) ? BOLD : 0) |
      ((direct.italic ?? styles.run(charStyle, "italic")) ? ITALIC : 0) |
      ((direct.underline ?? styles.run(charStyle, "underline")) ? UNDERLINE : 0);
    for (const c of r.children) {
      if (typeof c === "string") continue;
      switch (local(c.name)) {
        case "t": {
          const t = c.children.filter((x): x is string => typeof x === "string").join("");
          add(caps ? t.toUpperCase() : t, mark);
          break;
        }
        case "tab":
        case "ptab":
          add("\t", 0);
          break;
        case "br":
          if (attr(c, "type") === "page") {
            if (!text.trim()) pageBefore = true;
            else pageAfter = true;
          } else if (attr(c, "type") !== "column") add("\n", 0);
          break;
        case "cr":
          add("\n", 0);
          break;
        case "noBreakHyphen":
          add("-", mark);
          break;
      }
    }
  };
  const walk = (n: XNode) => {
    for (const c of n.children) {
      if (typeof c === "string") continue;
      const name = local(c.name);
      if (name === "r") run(c);
      else if (AROUND_RUNS.has(name)) walk(c);
    }
  };
  walk(p);

  // How far in it starts: its indent, then the spaces and tabs it starts with.
  const tabs = [...(styles.para(styleId, "tabs") ?? []), ...(own.tabs ?? [])].sort((a, b) => a - b);
  let pos = (own.left ?? styles.para(styleId, "left") ?? 0) + (own.firstLine ?? styles.para(styleId, "firstLine") ?? 0);
  let i = 0;
  for (; i < text.length && /[ \t\u00a0]/.test(text[i]); i++) {
    if (text[i] === "\t") pos = tabs.find((t) => t > pos) ?? (Math.floor(pos / defaultTab) + 1) * defaultTab;
    else pos += CHAR;
  }
  const spacing = kid(pPr, "spacing");
  return {
    para: {
      text: text.slice(i),
      style: style.slice(i),
      type: styles.element(styleId),
      indent: Math.max(0, pos) / CHAR,
      align: own.align ?? styles.para(styleId, "align") ?? "left",
      newPage: pageBefore,
      spaced: (twips(attr(spacing, "before")) ?? 0) > 0 || (twips(attr(spacing, "beforeLines")) ?? 0) > 0,
    },
    pageAfter,
  };
}

// ---------- The script ----------

const isEmpty = (p: Para | undefined) => !p || !tidy(p.text);

/**
 * Only there on paper, as other programs type them in: (MORE) and CONTINUED.
 * Not a number on its own, as text from a PDF has page numbers: a Word
 * document has those in its header, and a number in the text is the script's.
 */
const paperOnly = (t: string) => /^(?:\(MORE\)|\(?CONTINUED\)?:?(?:\s*\(\d+\))?|CONT(?:INUED|'D|’D)?:?)$/i.test(tidy(t));

/** Where the action starts: the leftmost a paragraph at the left goes. */
function leftEdge(paras: Para[]) {
  let min = Infinity;
  for (const p of paras) if (p.align === "left" && !isEmpty(p) && !paperOnly(p.text)) min = Math.min(min, p.indent);
  return Number.isFinite(min) ? min : 0;
}

/** Laid out by hand: many paragraphs set in from the action, as names and dialogue are. */
function laidOut(paras: Para[], left: number) {
  const used = paras.filter((p) => !isEmpty(p) && !p.type);
  // Centred lines aside: they're read by their place whether it's laid out by hand or not.
  const inset = used.filter((p) => p.align === "left" && p.indent - left >= 8).length;
  return inset >= 3 && inset >= used.length * 0.1;
}

/** At the left margin, what a line is by its capitals. */
function atLeftMargin(t: string): ElementType {
  if (looksLikeSceneHeading(t)) return "scene";
  if (isCaps(t) && /TO:$/.test(t)) return "transition";
  if (isCaps(t) && SHOT_START.test(t) && t.length <= 50) return "shot";
  return "action";
}

const inParens = (t: string) => /^\(.*\)?$/.test(t);

function scriptLines(paras: Para[]): ScriptLine[] {
  const left = leftEdge(paras);
  const byIndent = laidOut(paras, left);
  // Empty paragraphs between elements, as Fountain has blank lines (rather than space set before or after each):
  // if they're often between paragraphs, not only a stray one, or the one Word leaves at the end.
  let gaps = 0;
  let seen = false;
  let gap = false;
  for (const p of paras) {
    if (isEmpty(p)) gap = seen;
    else {
      if (gap) gaps++;
      gap = false;
      seen = true;
    }
  }
  const blanks = gaps > 0 && gaps >= paras.filter((p) => !isEmpty(p)).length / 4;
  const lines: ScriptLine[] = [];
  let speech = false;
  let last: ElementType | null = null;

  const guess = (p: Para, t: string, i: number): ElementType => {
    const at = p.indent - left;
    const next = paras[i + 1];
    const nextText = next ? tidy(next.text) : "";
    if (p.align === "right") return isCaps(t) ? "transition" : "action";
    // Centred: a name, if what follows is what it says (not a heading, another line in capitals or nothing: ACT ONE, THE END).
    if (p.align === "center") {
      if (speech) return inParens(t) ? "parenthetical" : "dialogue";
      return isCue(t) && nextText && !looksLikeSceneHeading(nextText) && !isCue(nextText) ? "character" : "action";
    }
    if (byIndent) {
      if (at >= 38 && isCaps(t)) return "transition";
      if (at >= 16 && isCue(t) && !t.startsWith("(")) return "character";
      if (at >= 10 && t.startsWith("(") && (speech || at < 25)) return "parenthetical";
      if (at >= 6) return speech ? "dialogue" : "action";
      return atLeftMargin(t);
    }
    // Nothing to go by but the words, and where they are.
    if (speech) {
      if (inParens(t)) return "parenthetical";
      // Without blank lines, a speech is a paragraph, perhaps with parentheticals.
      if (blanks || last !== "dialogue") return "dialogue";
    }
    if (isCue(t) && !looksLikeSceneHeading(t) && !/TO:$/.test(t) && nextText && !looksLikeSceneHeading(nextText) && (!blanks || isEmpty(paras[i - 1])))
      return "character";
    return atLeftMargin(t);
  };

  paras.forEach((p, i) => {
    const t = tidy(p.text);
    if (!t) {
      speech = false;
      return;
    }
    if (paperOnly(t)) return;
    const type = p.type ?? guess(p, t, i);
    push(lines, type, p.text, false, p.style);
    speech = type === "character" || (speech && (type === "dialogue" || type === "parenthetical"));
    last = type;
  });
  return lines;
}

// ---------- Its title page ----------

/**
 * Where the script starts: its first paragraph styled as an element (other
 * than action, which a title page's lines may be too), or that's a scene
 * heading or FADE IN at the left.
 */
function scriptStart(paras: Para[], left: number) {
  const i = paras.findIndex((p) => {
    const t = tidy(p.text);
    return !!t && ((!!p.type && p.type !== "action") || (p.align === "left" && p.indent - left < 6 && (looksLikeSceneHeading(t) || /^FADE IN\b/i.test(t))));
  });
  return i < 0 ? paras.length : i;
}

/** A sentence, as action is, not a line of a title page (an address's "Main St." aside). */
const prose = (t: string) =>
  /\p{Ll}/u.test(t) && t.split(" ").length >= 3 && /[.!?…]["'’”)]?$/.test(t) && !/\b(?:St|Ave|Rd|Blvd|Dr|Ste|Apt|Inc|Ltd|Co|Jr|Sr)\.$/.test(t);

/**
 * The title page at the start, and where the script starts after it: the
 * first page, if the script starts on a later one and the page has a title
 * on it (centred, or a credit); else what comes before the script's first
 * scene heading, if a credit's among it.
 */
function titlePage(paras: Para[]): { title: string; page: TitlePage; next: number } {
  const none = { title: "", page: emptyTitlePage(), next: 0 };
  const left = leftEdge(paras);
  const start = scriptStart(paras, left);
  const broke = paras.findIndex((p, i) => i > 0 && p.newPage && paras.slice(0, i).some((q) => !isEmpty(q)));
  const lines = (to: number) => paras.slice(0, to).flatMap((p) => p.text.split("\n").map(tidy));
  const credited = (to: number) => lines(to).some((l) => CREDIT.test(l));
  let end: number;
  if (broke > 0 && broke <= start && (credited(broke) || paras.slice(0, broke).some((p) => !isEmpty(p) && (p.align === "center" || p.indent - left >= 6)))) end = broke;
  else if (start > 0 && start < paras.length && credited(start)) {
    // With no page break to end it, it ends where the script's action does start, before its first scene heading.
    const first = paras.findIndex((p) => !isEmpty(p));
    const action = paras.findIndex((p, i) => i > first && i < start && p.align === "left" && p.indent - left < 6 && prose(tidy(p.text)));
    end = action < 0 ? start : action;
  } else return none;

  const groups: Group[] = [];
  let open = false;
  for (const p of paras.slice(0, end)) {
    if (p.spaced) open = false;
    const at = p.indent - left;
    const align: Align = p.align !== "left" ? p.align : at >= 38 ? "right" : at >= 6 ? "center" : "left";
    for (const l of p.text.split("\n").map(tidy)) open = grouped(groups, open, align, l || null);
  }
  return { ...pageFromGroups(groups), next: end };
}

// ---------- The document ----------

/** The target of the package's (or a part's) relationship of a kind, from its .rels. */
function target(rels: Uint8Array | undefined, kind: string, base: string): string | undefined {
  if (!rels) return undefined;
  const root = parseXml(new TextDecoder().decode(rels));
  const rel = kids(findDeep(root, "Relationships") ?? root, "Relationship").find((r) => (attr(r, "Type") ?? "").endsWith(`/${kind}`));
  const to = rel && attr(rel, "Target");
  if (!to) return undefined;
  const path = to.startsWith("/") ? to.slice(1) : base + to;
  // "word/../x" → "x"
  const parts: string[] = [];
  for (const s of path.split("/")) {
    if (s === "..") parts.pop();
    else if (s && s !== ".") parts.push(s);
  }
  return parts.join("/").toLowerCase();
}

/** A Word document: each paragraph a line of its element, and its title page. */
export async function parseDocx(bytes: Uint8Array): Promise<Imported> {
  if (isOldWord(bytes)) throw new ImportError("It's locked with a password, or saved by an older Word. Open it in Word and save it as a Word Document (.docx), without a password.");
  if (!isZip(bytes)) throw new ImportError(NOT_WORD);
  const files = await unzip(bytes, (name) => name.endsWith(".xml") || name.endsWith(".rels"));
  const text = (name: string | undefined) => {
    const f = name ? files.get(name) : undefined;
    return f ? parseXml(new TextDecoder().decode(f)) : undefined;
  };
  const main = target(files.get("_rels/.rels"), "officeDocument", "") ?? "word/document.xml";
  const dir = main.slice(0, main.lastIndexOf("/") + 1);
  const rels = files.get(`${dir}_rels/${main.slice(dir.length)}.rels`);
  const doc = text(main);
  const body = doc && findDeep(doc, "body");
  if (!body) throw new ImportError(NOT_WORD);
  const styles = new Styles(text(target(rels, "styles", dir) ?? `${dir}styles.xml`));
  const settings = text(target(rels, "settings", dir) ?? `${dir}settings.xml`);
  const defaultTab = twips(attr(settings && findDeep(settings, "defaultTabStop"), "val")) || 720;

  const paras = paragraphs(body, styles, defaultTab);
  const front = titlePage(paras);
  return finish(scriptLines(paras.slice(front.next)), front.title, front.page);
}
