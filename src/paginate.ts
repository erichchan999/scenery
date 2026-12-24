// Laying the script out on pages, as it prints: each element wrapped to its
// column in Courier's fixed-width characters, then filled onto pages of 54
// lines the way screenwriting programs do it:
//
// - a scene heading or shot never ends a page: it goes over with what follows;
// - action that doesn't fit breaks at the end of a sentence, leaving at least
//   two lines on each page, or else goes over whole;
// - a speech that doesn't fit breaks inside its dialogue, at the end of a
//   sentence, with (MORE) under the part on this page and the character's
//   name again, with (CONT'D), over the rest; never straight after the name
//   or a parenthetical. If it can't, it goes over whole.
//
// The editor lays its pages out from the same layout, so they're the printed ones.

import {
  CONTINUED,
  ELEMENT,
  PAGE,
  atLeft,
  continuedLines,
  isBlank,
  printed,
  trimMarked,
  spaceBefore,
  type ElementType,
  type Script,
} from "./script";

/** One wrapped line: its text, and where in the element's text it starts. */
export interface WrappedRow {
  text: string;
  at: number;
}

/** Chinese, Japanese and Korean characters, which are as wide as they're tall. */
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/;

/** How wide a character is, in thirds of a column of Courier. (An accent that's a character of its own goes over the letter before it.) */
const thirds = (c: string) => (c < "\u0300" ? 3 : c <= "\u036f" ? 0 : WIDE.test(c) ? 5 : 3);

/** Marks that stay with what's before them, with what's after, and (a hyphen and a space that are there not to break) with both. */
const CLOSING = /[!),./:;?\]}\u3000、。々〉》」』】〕〗〙〛〜〞゛゜ゝゞ゠・ヽヾ！％），．：；？］｝｡｣､･]/;
const OPENING = /[([{¡¿‚„〈《「『【〔〖〘〚〝（［｛｢]/;
const STUCK = /[\u2011\u202f]/;
const QUOTE = /["'‘’“”‹›«»]/;
const DASH = /[-‐‒–]/;
/** What goes before an amount, and after one: "£5", "45°". */
const BEFORE_AMOUNT = /[$+£€¥＄￡￥]/;
const AFTER_AMOUNT = /[%¢°′″]/;

const isDigit = (c: string) => c >= "0" && c <= "9";
const isLatin = (c: string | undefined) => c !== undefined && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || isDigit(c));

/** Firefox, by a setting only it has. */
const FIREFOX = typeof CSS !== "undefined" && CSS.supports("-moz-appearance", "none");

/**
 * Whether a row can end between two characters of ASCII in Firefox, which goes
 * by Unicode's rules there too: after a slash, "!", "?" or "|" ("INT./|EXT."),
 * and a hyphen, but not between two or before a number ("wait--|what",
 * "|555-0123").
 */
function endsInFirefox(a: string, b: string): boolean {
  if (/[-!"'),./:;?\]|}]/.test(b)) return false;
  const opens = /[([{]/.test(b);
  const amount = /[$%+\\]/.test(b);
  if (/[!?|]/.test(a)) return true;
  if (/[-/]/.test(a)) return !isDigit(b);
  if (/[,.:;]/.test(a)) return opens || amount;
  if (/[)\]]/.test(a)) return opens;
  if (/[$%+\\]/.test(a)) return amount;
  return a === "}" && !amount;
}

/**
 * Whether a row can end before character `j` of a text, as the browser has it:
 * after spaces; either side of an em dash, and after any other dash, an
 * ellipsis or a question mark ("it--|that", "10-|12", "word|—|word"); before
 * a bracket straight after a mark; and either side of a wide character. Not
 * between a mark and what it stays with ("wait—”"), nor after a dash with a
 * space before it (but a hyphen starting a word: "-|like"). It goes by
 * Unicode's rules (its report 14), and between two characters of ASCII by
 * Chrome's own, which Safari shares and Firefox doesn't.
 */
function endsBefore(text: string, j: number): boolean {
  const a = text[j - 1];
  const b = text[j];
  if (a === " " || b === " ") return b !== " ";
  if (isLatin(a) && isLatin(b)) return false;
  if (a <= "~" && b <= "~") {
    if (FIREFOX) return endsInFirefox(a, b);
    if (a === "-") return isDigit(b) ? isLatin(text[j - 2]) : !/[!$),./:;?\]}]/.test(b);
    if (a === "?") return !/[!"'),./:;?\]}]/.test(b);
    return /[(<[{]/.test(b) && /[!"#%&)*+,.:;=>\\\]|}~]/.test(a);
  }
  if (STUCK.test(b)) return DASH.test(a);
  if (STUCK.test(a) || OPENING.test(a) || CLOSING.test(b) || DASH.test(b) || b === "…") return false;
  // Quotation marks have a place to break on their outer side only with wide characters either side of them.
  if (/[‘“‹«]/.test(b)) return WIDE.test(a) && WIDE.test(text[j + 1]);
  if (/[’”›»]/.test(a)) return WIDE.test(text[j - 2]) && WIDE.test(b);
  if (QUOTE.test(a) || QUOTE.test(b)) return false;
  if (b === "—") return a !== "—";
  if (/[—…!?/}]/.test(a)) return true;
  if (WIDE.test(a) || WIDE.test(b)) return !BEFORE_AMOUNT.test(a) && !AFTER_AMOUNT.test(b);
  const starts = OPENING.test(b) || BEFORE_AMOUNT.test(b) || AFTER_AMOUNT.test(b);
  if (DASH.test(a)) return starts || isDigit(b) || FIREFOX || (j > 1 && text[j - 2] !== " ");
  return starts && (/[),.:;\]]/.test(a) || BEFORE_AMOUNT.test(a) || AFTER_AMOUNT.test(a));
}

/**
 * Wrap text to `width` columns as a browser wraps it with `white-space:
 * pre-wrap; overflow-wrap: anywhere`: where a row can end (see above), any
 * spaces there hanging at its end; a word too long for a row breaks where the
 * row ends. Empty text is one empty row.
 */
export function wrap(text: string, width: number): WrappedRow[] {
  const rows: WrappedRow[] = [];
  let at = 0;
  for (;;) {
    let used = 0;
    let cut = 0; // the last place it can end
    let j = at;
    for (; j < text.length; j++) {
      if (j > at && endsBefore(text, j)) cut = j;
      used += thirds(text[j]);
      if (used > 3 * width && text[j] !== " ") break;
    }
    if (j < text.length && cut === 0) {
      // Between characters, not in the middle of one (an emoji is two in the text), and at least one to a row.
      cut = /[\udc00-\udfff]/.test(text[j]) ? j - 1 : j;
      if (cut <= at) cut = at + (text.codePointAt(at)! > 0xffff ? 2 : 1);
    }
    const end = j < text.length ? cut : j;
    rows.push({ text: text.slice(at, end).trimEnd(), at });
    if (end === text.length) return rows;
    at = end;
  }
}

export type RowKind = ElementType | "more" | "blank";

/** A line of a printed page. `line`: the script line it comes from. */
export interface PrintRow {
  kind: RowKind;
  text: string;
  line: number;
  /** How its text is marked (bold, italic, underline: see ScriptLine.style), if any of it is. */
  style?: string;
}

export interface Page {
  rows: PrintRow[];
  /** Where in the script the page starts: a line, and a character of its text (as typed). */
  start: { line: number; at: number };
}

interface Block {
  line: number;
  /** The line's text as typed. */
  source: string;
  type: ElementType;
  /** Where it's laid out: as its type, but a transition at the left margin as action. */
  place: ElementType;
  /** As printed. */
  text: string;
  /** How that's marked, a digit a character. */
  marks: string;
  rows: WrappedRow[];
  before: number;
}

/** What's left of a block still to place: its text from `offset` on, wrapped. */
interface Part {
  block: Block;
  offset: number;
  rows: WrappedRow[];
}

const whole = (block: Block): Part => ({ block, offset: 0, rows: block.rows });

const isHeading = (b: Block | undefined) => b?.type === "scene" || b?.type === "shot";

/** The block's rows as printed lines; `offset`: where in its text the part they're wrapped from starts. */
const asPrinted = (b: Block, rows: WrappedRow[], offset = 0, kind: RowKind = b.place): PrintRow[] =>
  rows.map((r) => {
    const style = b.marks.slice(offset + r.at, offset + r.at + r.text.length);
    return /[1-7]/.test(style) ? { kind, text: r.text, line: b.line, style } : { kind, text: r.text, line: b.line };
  });

/** Where in the line as typed a character of the block's text is (a parenthetical gains its bracket, and loses spaces before it). */
function typedAt(b: Block, offset: number): number {
  if (offset === 0) return 0;
  const shift = b.type === "parenthetical" ? b.source.length - b.source.trimStart().length - (b.source.trim().startsWith("(") ? 0 : 1) : 0;
  return Math.max(0, Math.min(b.source.length, offset + shift));
}

/**
 * The places a part can break at the end of a sentence with what stays in
 * `space` rows: what does (wrapped), and where the rest starts, the latest
 * first. Only where the rest has something in it.
 */
function sentenceBreaks(part: Part, space: number): { here: WrappedRow[]; next: number }[] {
  // A paragraph can go on for pages: no further than a sentence could end that fits.
  const beyond = part.rows[space + 2];
  const text = part.block.text.slice(part.offset, beyond && part.offset + beyond.at);
  const width = ELEMENT[part.block.place].width;
  const out: { here: WrappedRow[]; next: number }[] = [];
  // (Chinese and Japanese put no space after a full stop, which is one of their own.)
  for (const m of text.matchAll(/(?:[.?!…]+["'”’)\]]* +|[。？！]+["'”’」』）]* *)(?=\S)/g)) {
    const end = m.index + m[0].trimEnd().length;
    const here = wrap(text.slice(0, end), width);
    if (here.length > space) break;
    out.push({ here, next: part.offset + m.index + m[0].length });
  }
  return out.reverse();
}

function restOf(part: Part, next: number): Part {
  return { block: part.block, offset: next, rows: wrap(part.block.text.slice(next), ELEMENT[part.block.place].width) };
}

/**
 * Lay the script out on pages. An empty script has none. Empty lines aren't
 * printed; `emptyLines`: they take a row (and the space before it) as they
 * do in the script on screen, while they're there to be typed in.
 */
export function paginate(lines: Script, { emptyLines = false }: { emptyLines?: boolean } = {}): Page[] {
  const continued = continuedLines(lines);
  const left = atLeft(lines);
  const blocks: Block[] = [];
  let previous: ElementType | null = null;
  lines.forEach((line, i) => {
    const blank = isBlank(line);
    if (blank && !emptyLines) return;
    const p = blank ? { text: "", style: "" } : line.type === "parenthetical" ? printed(line) : trimMarked(printed(line), false);
    let text = p.text;
    if (line.type === "character" && continued.has(i)) text += ` ${CONTINUED}`;
    const place = left.has(i) ? "action" : line.type;
    blocks.push({ line: i, source: line.text, type: line.type, place, text, marks: p.style, rows: wrap(text, ELEMENT[place].width), before: spaceBefore(line.type, previous) });
    previous = line.type;
  });

  const pages: Page[] = [];
  let page: Page = { rows: [], start: { line: 0, at: 0 } };
  const newPage = () => {
    page = { rows: [], start: { line: 0, at: 0 } };
    pages.push(page);
  };
  newPage();
  const fresh = () => page.rows.length === 0;
  const room = () => PAGE.lines - page.rows.length;
  /** Space taken by the blank lines before a block, here: none at the top of a page. */
  const gap = (b: Block, before = b.before) => (fresh() ? 0 : before);

  function put(b: Block, rows: PrintRow[], from: Page["start"], before = b.before) {
    if (fresh()) page.start = from;
    else for (let n = 0; n < before; n++) page.rows.push({ kind: "blank", text: "", line: b.line });
    page.rows.push(...rows);
  }
  const putPart = (p: Part, before = p.block.before, rows = p.rows) =>
    put(p.block, asPrinted(p.block, rows, p.offset), { line: p.block.line, at: typedAt(p.block, p.offset) }, before);

  /** Action (or anything else that can run on): here if it fits, else broken at a sentence, else on the next page. */
  function placeFlowing(b: Block, canBreak: boolean) {
    let part = whole(b);
    let before = b.before;
    for (;;) {
      if (gap(b, before) + part.rows.length <= room()) return putPart(part, before);
      const space = room() - gap(b, before);
      const min = fresh() ? 1 : 2;
      const cut = canBreak ? sentenceBreaks(part, space).find((s) => s.here.length >= min && restOf(part, s.next).rows.length >= min) : undefined;
      if (cut) {
        putPart(part, before, cut.here);
        part = restOf(part, cut.next);
      } else if (fresh()) {
        // Longer than a page, with no sentence to break at: break where the page ends.
        putPart(part, before, part.rows.slice(0, space));
        part = restOf(part, part.offset + part.rows[space].at);
      } else {
        newPage();
        continue;
      }
      newPage();
      before = 0;
    }
  }

  /** A character's name and what they say, kept together or broken inside the dialogue with (MORE) and (CONT'D). */
  function placeSpeech(cue: Block, followers: Block[]) {
    let parts = followers.map(whole);
    let name: PrintRow[] = asPrinted(cue, cue.rows);
    let before = cue.before;
    let first = true;
    const rowsOf = (ps: Part[]) => ps.reduce((n, p) => n + p.rows.length, 0);
    for (;;) {
      const taken = gap(cue, before) + name.length;
      if (taken + rowsOf(parts) <= room()) {
        if (first) put(cue, name, { line: cue.line, at: 0 }, before);
        else page.rows.push(...name);
        parts.forEach((p) => putPart(p, 0));
        return;
      }
      // Room for the speech's lines here, leaving one for (MORE).
      const space = room() - taken - 1;
      const strict = !fresh();
      let best: { index: number; here: WrappedRow[]; next: Part[] } | null = null;
      let used = 0;
      for (let k = 0; k < parts.length && used < space; k++) {
        const p = parts[k];
        if (p.block.type === "dialogue") {
          const after = parts.slice(k + 1);
          const min = strict ? 2 : 1;
          const options = sentenceBreaks(p, space - used).map((s) => ({ here: s.here, next: () => [restOf(p, s.next), ...after] }));
          if (after.length && used + p.rows.length <= space) options.unshift({ here: p.rows, next: () => after });
          for (const o of options) {
            if (used + o.here.length < min) continue;
            const next = o.next();
            if (rowsOf(next) < min) continue;
            if (!best || used + o.here.length > rowsOf(parts.slice(0, best.index)) + best.here.length) best = { index: k, here: o.here, next };
            break; // the options run latest first: the first that fits is the most that fits
          }
        }
        used += p.rows.length;
      }
      if (!best && strict) {
        newPage();
        before = 0;
        continue;
      }
      if (!best && space <= 0) {
        // A name so long it fills the page by itself: no (MORE), just go on.
        if (first) put(cue, name, { line: cue.line, at: 0 }, before);
        else page.rows.push(...name);
        for (const p of parts) {
          p.rows.forEach((r, n) => {
            if (room() <= 0) {
              newPage();
              page.start = { line: p.block.line, at: typedAt(p.block, p.offset + r.at) };
            }
            page.rows.push(...asPrinted(p.block, p.rows.slice(n, n + 1), p.offset));
          });
        }
        return;
      }
      if (!best) {
        // Longer than a page with no sentence to break at: break where the page ends.
        let k = 0;
        let left = space;
        while (k < parts.length && parts[k].rows.length <= left) left -= parts[k++].rows.length;
        const p = parts[k];
        best =
          left === 0
            ? { index: k, here: [], next: parts.slice(k) }
            : { index: k, here: p.rows.slice(0, left), next: [restOf(p, p.offset + p.rows[left].at), ...parts.slice(k + 1)] };
      }
      if (first) put(cue, name, { line: cue.line, at: 0 }, before);
      else page.rows.push(...name);
      parts.slice(0, best.index).forEach((p) => putPart(p, 0));
      const split = parts[best.index];
      page.rows.push(...asPrinted(split.block, best.here, split.offset), { kind: "more", text: "(MORE)", line: split.block.line });
      newPage();
      const resume = best.next[0];
      page.start = { line: resume.block.line, at: typedAt(resume.block, resume.offset) };
      const again = /\(\s*CONT(?:'|’|\.|INU)/i.test(cue.text) ? cue.text : `${cue.text} ${CONTINUED}`;
      name = asPrinted(cue, wrap(again, ELEMENT.character.width));
      parts = best.next;
      before = 0;
      first = false;
    }
  }

  /** Put down block `i` (a character's name with all that's said under it). Which is next. */
  function place(i: number): number {
    const b = blocks[i];
    if (b.type !== "character") {
      placeFlowing(b, b.type === "action" || b.type === "dialogue");
      return i + 1;
    }
    let j = i + 1;
    while (j < blocks.length && (blocks[j].type === "dialogue" || blocks[j].type === "parenthetical")) j++;
    placeSpeech(b, blocks.slice(i + 1, j));
    return j;
  }

  /**
   * Whether heading `i` can go on this page with what it's over: any headings
   * straight after it, and the start of what's under them. They're put down
   * to see, and taken off again.
   */
  function headsHere(i: number): boolean {
    let last = i + 1;
    while (isHeading(blocks[last])) last++;
    // More than a few in a row have nothing under them (an outline): each only goes with the next.
    if (last - i > 3) last = i + 1;
    const here = page;
    const was = { pages: pages.length, rows: page.rows.length, start: page.start };
    let fits = true;
    for (let j = i; fits && j <= last && j < blocks.length; ) {
      const rows = here.rows.length;
      j = place(j);
      fits = here.rows.length > rows;
    }
    pages.length = was.pages;
    page = here;
    page.rows.length = was.rows;
    page.start = was.start;
    return fits;
  }

  for (let i = 0; i < blocks.length; i = place(i)) {
    if (!isHeading(blocks[i]) || fresh() || headsHere(i)) continue;
    // A heading goes over to the next page with what follows, rather than end this one...
    const here = page;
    newPage();
    if (headsHere(i)) continue;
    // ...unless that wouldn't start under it there either (it's longer than a page): it'd have one to itself.
    pages.pop();
    page = here;
  }
  return pages[0].rows.length ? pages : [];
}

/** The page (0-based) a place in the script (a line, and a character of it) is on. */
export function pageAt(pages: readonly Page[], line: number, at = 0): number {
  let found = 0;
  pages.forEach((p, i) => {
    if (p.start.line < line || (p.start.line === line && p.start.at <= at)) found = i;
  });
  return found;
}
