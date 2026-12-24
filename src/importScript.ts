// Reading a screenplay written elsewhere into the Script tab: a Final Draft
// file (.fdx), Fountain (.fountain, .spmd), or plain text laid out as a
// screenplay (copied from a PDF, or saved as text by another program). A
// Word document (.docx) is read in importDocx.ts, with some of what's here.
// See SCOPE.md, "Importing a script".
//
// Each element becomes one line of the script: lines a paragraph was wrapped
// onto join back into one, as the Script tab wraps them itself.

import { emptyTitlePage, type TitlePage } from "./model";
import { newlines, seen } from "./read";
import { BOLD, ITALIC, UNDERLINE, continuedLines, isCaps, lineOf, looksLikeSceneHeading, marksOf, speakerName, type ElementType, type MarkedText, type ScriptLine } from "./script";

export interface Imported {
  lines: ScriptLine[];
  /** The title on its title page, if it has one. */
  title: string;
  titlePage: TitlePage;
}

/** A file that can't be imported; the message is shown as is. */
export class ImportError extends Error {}

/** What the file dialogs offer. */
export const SCRIPT_EXTENSIONS = [".fdx", ".fountain", ".spmd", ".docx", ".txt"];

/** Runs of spaces and tabs as one space, and none at either end. */
export const tidy = (t: string) => seen(t).replace(/[\s\u00a0]+/g, " ").trim();

/** Add text to the script: onto the line before if it's the same element and `join`, else as a line of its own. */
export function push(lines: ScriptLine[], type: ElementType, text: string, join = false, style = "") {
  const t = tidyMarked({ text, style });
  if (!t.text) return;
  const last = lines[lines.length - 1];
  if (join && last?.type === type) lines[lines.length - 1] = lineOf(type, `${last.text} ${t.text}`, `${marksOf(last)}0${t.style}`);
  else lines.push(lineOf(type, t.text, t.style));
}

/** As tidy, keeping each character's mark. */
function tidyMarked({ text, style }: MarkedText): MarkedText {
  let t = "";
  let s = "";
  /** After a space, or at the start: another space isn't wanted. */
  let spaced = true;
  for (let i = 0; i < text.length; i++) {
    if (!seen(text[i])) continue;
    const space = /[\s\u00a0]/.test(text[i]);
    if (space && spaced) continue;
    t += space ? " " : text[i];
    s += style[i] ?? "0";
    spaced = space;
  }
  return spaced ? { text: t.slice(0, -1), style: s.slice(0, -1) } : { text: t, style: s };
}

/** A name that ends in a full stop: "JOHN JR.", "MR. T.". */
const SHORT_NAME = /(?:^|[\s.])(?:JR|SR|\p{Lu})\.$/u;

/** A character's name, perhaps with an extension in brackets, (V.O.), (cont'd)... */
export function isCue(t: string) {
  const name = t.replace(/\^$/, "").replace(/\(.*?\)/g, "").trim();
  return isCaps(name) && (!/[.!?:]$/.test(name) || SHORT_NAME.test(name)) && name.length <= 40;
}

/** A Fountain heading's scene number, "INT. HOUSE #12#", taken off ("EXT. HIGHWAY 101" keeps its 101). */
const unnumbered = (t: string) => t.replace(/\s*#[^#]*#\s*$/, "");

export function finish(lines: ScriptLine[], title = "", titlePage = emptyTitlePage()): Imported {
  if (!lines.length) throw new ImportError("There's no script in it to import.");
  return { lines: withoutWrittenContinueds(lines), title: tidy(title), titlePage };
}

const WRITTEN_CONTINUED = / *\(CONT(?:'|’)D\)$/i;

/**
 * Names with a (CONT'D) written after them, as other programs write them
 * in: without it where the script adds its own (the same character speaking
 * again in the scene), so it isn't left behind when that changes. Kept
 * where the script wouldn't add one.
 */
function withoutWrittenContinueds(lines: ScriptLine[]): ScriptLine[] {
  const cut = lines.map((l) => {
    const m = l.type === "character" ? WRITTEN_CONTINUED.exec(l.text) : null;
    return m ? lineOf(l.type, l.text.slice(0, m.index), marksOf(l).slice(0, m.index)) : l;
  });
  const auto = continuedLines(cut);
  return lines.map((l, i) => (cut[i] !== l && auto.has(i) ? cut[i] : l));
}

// ---------- Fountain ----------

/** What a backslash before it makes an ordinary character, and what each is while emphasis is looked for: one no text has. */
const ESCAPED = "*_\\";
const HIDDEN = "\ufdd0\ufdd1\ufdd2";

/** Fountain's emphasis (*italic*, **bold**, ***both***, _underline_) as marks on the text; escaped characters as themselves. */
function emphasis(raw: string): MarkedText {
  let text = raw.replace(/\\([*_\\])/g, (_, c: string) => HIDDEN[ESCAPED.indexOf(c)]);
  let marks = new Array<number>(text.length).fill(0);
  const take = (re: RegExp, bits: (marker: string) => number) => {
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const k = m[1].length;
      const from = m.index + k;
      const to = m.index + m[0].length - k;
      for (let i = from; i < to; i++) marks[i] |= bits(m[1]);
      text = text.slice(0, m.index) + text.slice(from, to) + text.slice(to + k);
      marks = [...marks.slice(0, m.index), ...marks.slice(from, to), ...marks.slice(to + k)];
    }
  };
  take(/(\*{1,3})(?=\S)(.+?)(?<=\S)\1/, (s) => (s.length === 3 ? BOLD | ITALIC : s.length === 2 ? BOLD : ITALIC));
  take(/(_)(?=\S)(.+?)(?<=\S)_/, () => UNDERLINE);
  return { text: text.replace(/[\ufdd0-\ufdd2]/g, (c) => ESCAPED[HIDDEN.indexOf(c)]), style: marks.join("") };
}

/** Push text marked up as Fountain marks it. */
const pushMarked = (lines: ScriptLine[], type: ElementType, raw: string, join = false) => {
  const e = emphasis(raw);
  push(lines, type, e.text, join, e.style);
};

/** Fountain's emphasis taken off (where the element has none); escaped characters as themselves. */
const plain = (t: string) => emphasis(t).text;

const TITLE_KEYS = /^(title|credit|authors?|source|draft date|date|contact(?: info)?|copyright|notes|revision)\s*:(.*)$/i;

/** The title page's keys at the top of a Fountain file, and where the script starts after them. */
function fountainTitlePage(rows: string[]): { title: string; page: TitlePage; next: number } {
  const page = emptyTitlePage();
  let title = "";
  let i = 0;
  while (i < rows.length && !rows[i].trim()) i++;
  if (i >= rows.length || !TITLE_KEYS.test(rows[i])) return { title, page, next: 0 };
  const values: Record<string, string[]> = {};
  let key = "";
  for (; i < rows.length && rows[i].trim(); i++) {
    const m = TITLE_KEYS.exec(rows[i]);
    if (m) {
      key = m[1].toLowerCase();
      values[key] = m[2].trim() ? [m[2].trim()] : [];
    } else if (key && /^(?: {3,}|\t)/.test(rows[i])) values[key].push(rows[i].trim());
    else if (/^[^:]+:/.test(rows[i])) key = ""; // a key of its own, left out
  }
  const get = (...keys: string[]) =>
    keys
      .flatMap((k) => values[k] ?? [])
      .map(plain)
      .join("\n");
  title = get("title").replace(/\n/g, " ");
  page.credit = get("credit").replace(/\n/g, " ");
  page.authors = get("author", "authors");
  page.source = get("source");
  page.draft = get("draft date", "date", "revision");
  page.contact = get("contact", "contact info");
  if (/^written by$/i.test(page.credit)) page.credit = ""; // the usual one, which an empty credit stands for
  return { title, page, next: i };
}

/**
 * The text without its notes, [[like this]], and what's in the boneyard. One
 * begun and never ended is text. So is a note with an empty line in it (it
 * can only go on over a line of two spaces): a [[ left open would otherwise
 * take the script with it, up to the end of the next note.
 */
function withoutAsides(text: string): string {
  /** Where the next of these is, looked for again only once it's passed: any number of notes could be begun before it. */
  const next = (what: RegExp) => {
    let at = -1;
    return (from: number) => {
      if (at < from) {
        what.lastIndex = from;
        at = what.exec(text)?.index ?? Infinity;
      }
      return at;
    };
  };
  const noteEnd = next(/\]\]/g);
  const boneyardEnd = next(/\*\//g);
  const emptyLine = next(/\n[ \t]?(?=\n)/g);
  let out = "";
  let from = 0;
  const begins = /\[\[|\/\*/g;
  for (let m; (m = begins.exec(text)); ) {
    const inside = begins.lastIndex;
    const note = m[0] === "[[";
    const end = note ? noteEnd(inside) : boneyardEnd(inside);
    if (end === Infinity || (note && emptyLine(inside) < end)) continue;
    // A character no text has holds its place.
    out += `${text.slice(from, m.index)}\ufdd3`;
    from = begins.lastIndex = end + 2;
  }
  return (
    (out + text.slice(from))
      // Where they have a line to themselves, that goes too: what's said on either side of it is still one speech.
      .replace(/^[ \t]*\ufdd3[ \t\ufdd3]*\n/gm, "")
      .replace(/\ufdd3/g, "")
  );
}

/** Page breaks, sections and synopses. */
const LEFT_OUT = /^(?:={3,}$|#|=(?!=))/;

/**
 * A Fountain file (fountain.io/syntax): its title page, then the script.
 * Sections, synopses, notes and the boneyard are left out; centred text and
 * lyrics come in as action and dialogue.
 */
export function parseFountain(text: string): Imported {
  const rows = withoutAsides(newlines(text.replace(/^\ufeff/, ""))).split("\n");
  const front = fountainTitlePage(rows);
  const lines: ScriptLine[] = [];
  const blank = (i: number) => i < 0 || i >= rows.length || rows[i].trim() === "";
  /** Nothing there, or something left out: what's on either side of it is apart. (Straight under a name, though, it's said.) */
  const gap = (i: number) => blank(i) || LEFT_OUT.test(rows[i].trim());

  let speech = false;
  /** The dialogue goes on in a new paragraph (after a line of two spaces). */
  let newParagraph = false;
  for (let i = front.next; i < rows.length; i++) {
    const raw = rows[i];
    const t = raw.trim();
    if (t === "") {
      // In a speech, a line of two spaces keeps it going.
      if (speech && raw.length >= 2 && !blank(i + 1)) {
        newParagraph = true;
        continue;
      }
      speech = false;
      continue;
    }
    const after = gap(i - 1);

    if (speech) {
      const s = emphasis(t);
      if (/^\(.*\)$/.test(s.text)) push(lines, "parenthetical", s.text, false, s.style);
      else {
        const lyric = /^~\s*/.exec(s.text)?.[0].length ?? 0;
        push(lines, "dialogue", s.text.slice(lyric), !newParagraph, s.style.slice(lyric));
      }
      newParagraph = false;
      continue;
    }

    // Marked by its first character.
    if (LEFT_OUT.test(t)) continue;
    if (t.startsWith("!")) {
      pushMarked(lines, "action", t.slice(1), !after);
      continue;
    }
    if (t.startsWith("@")) {
      push(lines, "character", plain(t.slice(1)).replace(/\s*\^$/, ""));
      speech = !blank(i + 1);
      continue;
    }
    if (/^\.[^.]/.test(t)) {
      push(lines, "scene", unnumbered(plain(t.slice(1))));
      continue;
    }
    if (t.startsWith(">") && t.endsWith("<")) {
      pushMarked(lines, "action", t.slice(1, -1));
      continue;
    }
    if (t.startsWith(">")) {
      push(lines, "transition", plain(t.slice(1)));
      continue;
    }
    if (t.startsWith("~")) {
      pushMarked(lines, "action", t.slice(1), !after);
      continue;
    }

    // Known by its place and its capitals.
    if (after && looksLikeSceneHeading(t)) {
      push(lines, "scene", unnumbered(plain(t)));
      continue;
    }
    if (after && gap(i + 1) && isCaps(t) && /TO:$/.test(t)) {
      push(lines, "transition", plain(t));
      continue;
    }
    if (after && !blank(i + 1) && isCue(t) && !looksLikeSceneHeading(t)) {
      push(lines, "character", plain(t).replace(/\s*\^$/, ""));
      speech = true;
      newParagraph = false;
      continue;
    }
    pushMarked(lines, "action", t, !after);
  }
  return finish(lines, front.title, front.page);
}

// ---------- Final Draft ----------

export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: (XNode | string)[];
}

const ENTITIES = new Map(Object.entries({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: "\u00a0" }));

const decode = (t: string) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES.get(e.toLowerCase()) ?? m;
  });

/** How deep elements go. No script's go nearly this far, and what's read goes down a call for each. */
const DEEPEST = 500;

/**
 * Just enough of an XML reader for a Final Draft file (or a Word document's
 * parts): elements, their attributes and text. A comment, or the like,
 * that's never ended goes on to the end.
 */
export function parseXml(text: string): XNode {
  const root: XNode = { name: "", attrs: {}, children: [] };
  const stack = [root];
  const token = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<[?!][\s\S]*?(?:>|$)|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|</g;
  for (const m of text.matchAll(token)) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.children.push(m[1]);
    else if (m[6] !== undefined) top.children.push(decode(m[6]));
    else if (m[3]) {
      if (m[2]) {
        // Closes the nearest open element of that name, and any left open inside it.
        let at = stack.length - 1;
        while (at > 0 && stack[at].name !== m[3]) at--;
        if (at > 0) stack.length = at;
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const a of (m[4] ?? "").matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3] ?? "");
      const node: XNode = { name: m[3], attrs, children: [] };
      top.children.push(node);
      if (!m[5] && stack.length < DEEPEST) stack.push(node);
    }
  }
  return root;
}

const elements = (n: XNode, name: string) => n.children.filter((c): c is XNode => typeof c !== "string" && c.name === name);

function find(n: XNode, name: string): XNode | undefined {
  for (const c of n.children) {
    if (typeof c === "string") continue;
    if (c.name === name) return c;
    const inner = find(c, name);
    if (inner) return inner;
  }
  return undefined;
}

/** A paragraph's text: its <Text> runs, one after another. */
function textOf(p: XNode): string {
  return markedTextOf(p).text;
}

/** A paragraph's text and how it's marked: each <Text> run's Style ("Bold+Underline"), in capitals if that says so ("AllCaps"). */
function markedTextOf(p: XNode): MarkedText {
  let text = "";
  let style = "";
  const walk = (n: XNode) => {
    for (const c of n.children) {
      if (typeof c === "string") continue;
      if (c.name === "Text") {
        const t = c.children.filter((x): x is string => typeof x === "string").join("");
        const s = (c.attrs.Style ?? "").toLowerCase().split("+");
        const mark = (s.includes("bold") ? BOLD : 0) | (s.includes("italic") ? ITALIC : 0) | (s.includes("underline") ? UNDERLINE : 0);
        const said = s.includes("allcaps") ? t.toUpperCase() : t;
        text += said;
        style += String(mark).repeat(said.length);
      } else if (c.name !== "Paragraph") walk(c);
    }
  };
  walk(p);
  return { text, style };
}

/** What Final Draft's paragraphs come in as; those of any other type (General, New Act...), as action. */
const FDX_TYPES = new Map<string, ElementType>([
  ["scene heading", "scene"],
  ["character", "character"],
  ["parenthetical", "parenthetical"],
  ["dialogue", "dialogue"],
  ["lyrics", "dialogue"],
  ["transition", "transition"],
  ["shot", "shot"],
]);

/** The paragraphs of a <Content>, in order, those of dual dialogue one speech after the other. */
function paragraphs(content: XNode): XNode[] {
  const out: XNode[] = [];
  for (const p of elements(content, "Paragraph")) {
    const dual = find(p, "DualDialogue");
    if (dual) out.push(...paragraphs(dual));
    else out.push(p);
  }
  return out;
}

/** Lines of a title page with the same alignment, between blank lines. */
export interface Group {
  align: "left" | "center" | "right";
  lines: string[];
}

/** Add a line of a title page to its group; null for a blank line, which ends one. */
export function grouped(groups: Group[], open: boolean, align: Group["align"], t: string | null): boolean {
  if (t === null) return false;
  const last = groups[groups.length - 1];
  if (open && last.align === align) last.lines.push(t);
  else groups.push({ align, lines: [t] });
  return true;
}

/** A credit line: "Written by", "Screenplay by", "by". */
export const CREDIT = /^(?:[\w'’ &]+ )?by\s*:?$/i;

/**
 * A title page from its lines as placed: the first centred lines are the
 * title, the credit ("Written by") is followed by who wrote it, "Based on"
 * starts the source, and lines at the left and right (at the bottom) are the
 * contact details and the draft.
 */
export function pageFromGroups(groups: Group[]): { title: string; page: TitlePage } {
  const page = emptyTitlePage();
  const centred = groups.filter((g) => g.align === "center").map((g) => [...g.lines]);
  const title = centred.shift()?.join(" ") ?? "";
  const rest: string[] = [];
  while (centred.length) {
    const g = centred.shift()!;
    const credit = g.findIndex((l) => CREDIT.test(l));
    if (credit >= 0 && !page.authors) {
      rest.push(...g.slice(0, credit));
      page.credit = g[credit].replace(/\s*:$/, "");
      const names = credit < g.length - 1 ? g.slice(credit + 1) : (centred.shift() ?? []);
      page.authors = names.join("\n");
    } else if (/^based on\b/i.test(g[0]) && !page.source) page.source = g.join("\n");
    else rest.push(...g);
  }
  if (rest.length) page.source = [page.source, ...rest].filter(Boolean).join("\n");
  const side = (align: Group["align"]) =>
    groups
      .filter((g) => g.align === align)
      .map((g) => g.lines.join("\n"))
      .join("\n");
  page.contact = side("left");
  page.draft = side("right");
  if (/^written by$/i.test(page.credit)) page.credit = "";
  return { title, page };
}

/** Final Draft's title page: a paragraph a line, placed with blank ones between and each aligned. */
function fdxTitlePage(fd: XNode): { title: string; page: TitlePage } {
  const page = find(fd, "TitlePage");
  const content = page && find(page, "Content");
  if (!content) return { title: "", page: emptyTitlePage() };
  const groups: Group[] = [];
  let open = false;
  for (const p of elements(content, "Paragraph")) {
    const t = tidy(textOf(p));
    const a = (p.attrs.Alignment ?? "Left").toLowerCase();
    open = grouped(groups, open, a === "center" ? "center" : a === "right" ? "right" : "left", t || null);
  }
  return pageFromGroups(groups);
}

/** A Final Draft file: each paragraph a line of its element (others, such as act breaks, as action), and its title page. */
export function parseFdx(text: string): Imported {
  const fd = find(parseXml(text), "FinalDraft");
  const content = fd && elements(fd, "Content")[0];
  if (!fd || !content) throw new ImportError("It isn't a Final Draft script.");
  const lines: ScriptLine[] = [];
  for (const p of paragraphs(content)) {
    const type = FDX_TYPES.get((p.attrs.Type ?? "").toLowerCase()) ?? "action";
    const t = markedTextOf(p);
    push(lines, type, t.text, false, t.style);
  }
  const front = fdxTitlePage(fd);
  return finish(lines, front.title, front.page);
}

// ---------- Text laid out as a screenplay ----------

/** How far in a line starts, in characters (a tab to the next multiple of 8). */
function indentOf(raw: string) {
  let n = 0;
  for (const ch of raw) {
    if (ch === " ") n++;
    else if (ch === "\t") n = n - (n % 8) + 8;
    else break;
  }
  return n;
}

/** Lines that are only there on paper: page numbers, (MORE), CONTINUED. */
const PAPER_ONLY = /^(?:\d+[A-Z]?\.?|\(MORE\)|\(?CONTINUED\)?:?(?:\s*\(\d+\))?|CONT(?:INUED|'D|’D)?:?)$/i;

/** Shots, as they usually start. */
export const SHOT_START = /^(?:ANGLE|CLOSE|EXTREME|WIDE|POV|INSERT|BACK TO|ON |MOVING|TRACKING|HIGH ANGLE|LOW ANGLE|REVERSE|AERIAL|ESTABLISHING|TWO SHOT|MEDIUM|FULL SHOT|LONG SHOT|OVER THE SHOULDER|SERIES OF SHOTS|MONTAGE|INTERCUT)\b/;

/** A shooting script's scene numbers, out in the margins either side of a heading, taken off. */
const bare = (t: string) => t.replace(/^\d+[A-Z]{0,2}\.?\s{2,}(?=\S)/, "").replace(/(?<=\S)\s{2,}\d+[A-Z]{0,2}\.?$/, "");

/**
 * What a line of a script laid out on the page is, by how far it's set in
 * from the action (`at`, in characters) and whether a speech is going on.
 */
export function byIndent(t: string, at: number, speech: boolean): ElementType {
  if (at >= 38 && isCaps(t)) return "transition";
  if (at >= 16 && isCue(t) && !t.startsWith("(")) return "character";
  if (at >= 10 && t.startsWith("(") && (speech || at < 25)) return "parenthetical";
  if (at >= 6) return speech ? "dialogue" : "action";
  return atLeftMargin(t);
}

/** At the left margin, what a line is by its capitals. */
export function atLeftMargin(t: string): ElementType {
  if (looksLikeSceneHeading(t)) return "scene";
  if (isCaps(t) && /TO:$/.test(t)) return "transition";
  if (isCaps(t) && SHOT_START.test(t) && t.length <= 50) return "shot";
  return "action";
}

/** How far in a line's text starts, past a scene number in the margin. */
function textIndent(raw: string) {
  const m = /^(\s*\d+[A-Z]{0,2}\.?\s{2,})\S/.exec(raw);
  return m ? indentOf(raw) + m[1].trimStart().length : indentOf(raw);
}

/** Only there on paper. */
const paperOnly = (raw: string) => PAPER_ONLY.test(bare(raw.trim()));

/** Where the action starts: the leftmost the text goes (page numbers and the like aside). */
function leftEdge(rows: string[]) {
  let min = Infinity;
  for (const r of rows) if (r.trim() && !paperOnly(r)) min = Math.min(min, textIndent(r));
  return Number.isFinite(min) ? min : 0;
}

/** Laid out as a screenplay: many lines set in from the action, as names and dialogue are. */
export function looksLaidOut(text: string): boolean {
  const rows = newlines(text).split(/[\n\f]/);
  const left = leftEdge(rows);
  const used = rows.filter((r) => r.trim() && !paperOnly(r));
  const inset = used.filter((r) => textIndent(r) - left >= 8).length;
  return inset >= 3 && inset >= used.length * 0.1;
}

/**
 * Plain text laid out as a screenplay, each element known by how far in it
 * starts compared with the action: dialogue about 10 characters in,
 * parentheticals 15, names 22, transitions over at the right.
 */
export function parseLaidOut(text: string): Imported {
  const rows = newlines(text.replace(/^\ufeff/, "")).split(/[\n\f]/);
  const left = leftEdge(rows);
  const front = laidOutTitlePage(rows, left);
  const lines: ScriptLine[] = [];
  let speech = false;
  let gap = true; // a blank line before this one
  let openParen = false;
  /** Who was speaking when a page ended with (MORE): their name again, with (CONT'D), goes on with it. */
  let more: string | null = null;
  for (const raw of rows.slice(front.next)) {
    const t = raw.trim();
    if (!t) {
      speech = false;
      gap = true;
      openParen = false;
      continue;
    }
    const at = textIndent(raw) - left;
    // A number straight under what's said or done, set in as that is, goes on with it ("...in room / 42."): it's not the page's.
    const goesOn = /^\d/.test(t) && !gap && (speech ? at >= 6 && at < 16 : at < 6 && lines[lines.length - 1]?.type === "action");
    if (paperOnly(raw) && !goesOn) {
      if (/^\(MORE\)$/i.test(t)) more = speakerName([...lines].reverse().find((l) => l.type === "character")?.text ?? "");
      continue;
    }
    const join = !gap;
    gap = false;
    if (more !== null && at >= 16 && isCue(t) && speakerName(t) === more) {
      // The same speech, over the page.
      more = null;
      speech = true;
      gap = false; // and what's said on this page joins what was said on the last
      continue;
    }
    more = null;

    if (openParen) {
      push(lines, "parenthetical", t, true);
      openParen = !t.includes(")");
      continue;
    }
    const type = at < 6 && looksLikeSceneHeading(bare(t)) ? "scene" : byIndent(t, at, speech);
    push(lines, type, type === "scene" ? bare(t) : t, (type === "dialogue" || type === "action") && join);
    if (type === "parenthetical") openParen = !t.includes(")");
    else if (type === "character") speech = true;
    else if (type !== "dialogue") speech = false;
  }
  return finish(lines, front.title, front.page);
}

/**
 * A title page at the top of laid-out text: lines before the script's first
 * scene heading (or FADE IN:) with a credit among them ("Written by"). Where
 * each line is (set in, at the left, or over at the right) says which part
 * it is.
 */
function laidOutTitlePage(rows: string[], left: number): { title: string; page: TitlePage; next: number } {
  const none = { title: "", page: emptyTitlePage(), next: 0 };
  const start = rows.findIndex((r) => {
    const t = bare(r.trim());
    return t !== "" && textIndent(r) - left < 6 && (looksLikeSceneHeading(t) || /^FADE IN\b/i.test(t));
  });
  if (start <= 0 || !rows.slice(0, start).some((r) => CREDIT.test(r.trim()))) return none;
  const groups: Group[] = [];
  let open = false;
  for (const r of rows.slice(0, start)) {
    const t = r.trim();
    const at = textIndent(r) - left;
    const align: Group["align"] = at >= 38 ? "right" : at >= 6 ? "center" : "left";
    // A number may be the title (1917), or go on with the lines above it (an address's): else it's the page's.
    const titles = align === "center" && !groups.some((g) => g.align === "center");
    if (t && paperOnly(r) && !(/^\d/.test(t) && (open || titles))) continue;
    open = grouped(groups, open, align, t ? tidy(t) : null);
  }
  return { ...pageFromGroups(groups), next: start };
}

// ---------- Any of them ----------

const UNSUPPORTED: Record<string, string> = {
  ".pdf": "PDFs can't be imported. Use its .fdx or Fountain file, or paste its text into a .txt file.",
  ".doc": "Older Word files (.doc) can't be imported. Open it in Word and save it as a Word Document (.docx) first.",
  ".celtx": "Celtx projects can't be imported. Export it as .fdx first.",
  ".highland": "Highland files can't be imported. Export it as Fountain or .fdx first.",
};

/** Read a screenplay file into lines of the script, by its name and what's in it. */
export function parseScriptFile(name: string, text: string): Imported {
  const ext = /\.[^.]+$/.exec(name.toLowerCase())?.[0] ?? "";
  if (UNSUPPORTED[ext]) throw new ImportError(UNSUPPORTED[ext]);
  if (text.includes("\u0000")) throw new ImportError("It isn't a script file. Try .fdx, .fountain, .docx or .txt.");
  if (ext === ".fdx" || /^\s*(?:<\?xml[^>]*>\s*)?<FinalDraft\b/.test(text.replace(/^\ufeff/, ""))) return parseFdx(text);
  if (ext === ".fountain" || ext === ".spmd") return parseFountain(text);
  return looksLaidOut(text) ? parseLaidOut(text) : parseFountain(text);
}

/** A file's text, as UTF-8 or UTF-16 (by its byte order mark), or else as Windows' Western encoding. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
