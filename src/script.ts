// The screenplay: a list of lines, each one element of the script (a scene
// heading, a line of dialogue...), and the pure edits the Script tab makes
// to it. See SCOPE.md, "The Script tab" and "Writing a script".
//
// Each edit returns new lines, reusing every line it didn't change: the
// editor redraws only the lines that are new objects.

import { isObject, list, newlines, seen, str } from "./read";

export const ELEMENTS = ["scene", "action", "character", "parenthetical", "dialogue", "transition", "shot"] as const;
export type ElementType = (typeof ELEMENTS)[number];

export interface ScriptLine {
  type: ElementType;
  /**
   * As typed. Scene headings, character names, transitions and shots show
   * and print in capitals, so changing a line to another element gets back
   * what was typed.
   */
  text: string;
  /**
   * How the text is marked, if any of it is: a digit for each character,
   * bold 1 + italic 2 + underline 4 ("0" for plain). Left out where the
   * whole line is plain.
   */
  style?: string;
}

export type Script = readonly ScriptLine[];

// ---------- Bold, italic and underline ----------

export const BOLD = 1;
export const ITALIC = 2;
export const UNDERLINE = 4;

/** Marks fitted to a text's length: cut short, or made up with plain. */
const fitted = (style: string | undefined, length: number) => {
  const s = style ?? "";
  return s.length === length ? s : (s + "0".repeat(Math.max(0, length - s.length))).slice(0, length);
};

/** A line's marks: a digit for each character of its text. */
export const marksOf = (line: ScriptLine) => fitted(line.style, line.text.length);

/** A line, its marks left out if there are none. */
export function lineOf(type: ElementType, text: string, style?: string): ScriptLine {
  const s = style === undefined ? "" : fitted(style, text.length);
  return /[1-7]/.test(s) ? { type, text, style: s } : { type, text };
}

/** How text typed at `offset` in a line is marked: as the character before it (at its start, the first). */
export function markAt(line: ScriptLine, offset: number): number {
  const m = marksOf(line);
  return Number(m[offset > 0 ? offset - 1 : 0] ?? 0);
}

/** A mark's class names, for the stylesheet: "mark-b mark-i"... */
export const markClass = (mark: number) =>
  [mark & BOLD ? "mark-b" : "", mark & ITALIC ? "mark-i" : "", mark & UNDERLINE ? "mark-u" : ""].filter(Boolean).join(" ");

/** A text in runs marked the same way. */
export function runsOf(text: string, style: string | undefined): { text: string; mark: number }[] {
  const m = fitted(style, text.length);
  const out: { text: string; mark: number }[] = [];
  for (let i = 0; i < text.length; ) {
    let j = i + 1;
    while (j < text.length && m[j] === m[i]) j++;
    out.push({ text: text.slice(i, j), mark: Number(m[i]) });
    i = j;
  }
  return out;
}

/** Every character from `start` to `end` has the mark (and there's at least one). */
export function allMarked(lines: Script, start: Pos, end: Pos, bit: number): boolean {
  let any = false;
  for (let i = start.line; i <= end.line; i++) {
    const m = marksOf(lines[i]);
    const from = i === start.line ? start.offset : 0;
    const to = i === end.line ? end.offset : m.length;
    for (let k = from; k < to; k++) {
      if (!(Number(m[k]) & bit)) return false;
      any = true;
    }
  }
  return any;
}

/** Mark the text from `start` to `end` (or, `on` false, unmark it). The same lines if that changes nothing. */
export function markText(lines: Script, start: Pos, end: Pos, bit: number, on: boolean): Script {
  let changed = false;
  const next = lines.map((line, i) => {
    if (i < start.line || i > end.line) return line;
    const from = i === start.line ? start.offset : 0;
    const to = i === end.line ? end.offset : line.text.length;
    if (from >= to) return line;
    const m = marksOf(line);
    let out = m.slice(0, from);
    for (let k = from; k < to; k++) out += String(on ? Number(m[k]) | bit : Number(m[k]) & ~bit);
    out += m.slice(to);
    if (out === m) return line;
    changed = true;
    return lineOf(line.type, line.text, out);
  });
  return changed ? next : lines;
}

/** The US Letter page, in characters (tenths of an inch, Courier 12pt) and lines (sixths of an inch). */
export const PAGE = {
  /** Columns across the page: 8.5in. */
  cols: 85,
  /** Lines down the page: 11in. */
  rows: 66,
  /** Lines above the text: 1in. */
  top: 6,
  /** Lines of text on a page, leaving 1in at the bottom too. */
  lines: 54,
  /** The line the page number is on: 0.5in from the top. */
  numberRow: 3,
  /** The left edge of scene headings and action: 1.5in. */
  left: 15,
  /** Their right edge, where the page number ends too: 7.5in. */
  right: 75,
} as const;

export interface ElementInfo {
  name: string;
  /** Its name where there's little room (a narrow toolbar). */
  short: string;
  /** The picker's key for it. */
  key: string;
  /** Where its text starts, in characters from the page's left edge. */
  left: number;
  /** How many characters fit on one of its lines. */
  width: number;
  /** Ends at the right of its column instead (transitions). */
  right?: boolean;
  /** Shown and printed in capitals. */
  caps: boolean;
  /** Where Enter at the end of it goes on to. */
  next: ElementType;
}

/** Each element's place on the page: the common Hollywood layout. Enter goes on as a screenwriter usually would. */
export const ELEMENT: Record<ElementType, ElementInfo> = {
  scene: { name: "Scene", short: "Scene", key: "S", left: 15, width: 60, caps: true, next: "action" },
  action: { name: "Action", short: "Action", key: "A", left: 15, width: 60, caps: false, next: "action" },
  character: { name: "Character", short: "Char.", key: "C", left: 37, width: 38, caps: true, next: "dialogue" },
  parenthetical: { name: "Parenthetical", short: "Paren.", key: "P", left: 31, width: 25, caps: false, next: "dialogue" },
  dialogue: { name: "Dialogue", short: "Dial.", key: "D", left: 25, width: 35, caps: false, next: "action" },
  transition: { name: "Transition", short: "Trans.", key: "T", left: 45, width: 30, right: true, caps: true, next: "scene" },
  shot: { name: "Shot", short: "Shot", key: "H", left: 15, width: 60, caps: true, next: "action" },
};

const SPEECH = new Set<ElementType>(["character", "parenthetical", "dialogue"]);

/**
 * Blank lines before a line, given the line before it, as Final Draft's
 * standard screenplay template has them: two before a scene heading or a
 * shot, so each new scene stands apart; none inside a speech (a parenthetical
 * or dialogue straight after its character, parenthetical or dialogue); one
 * before anything else. None at the very start (nor, paginate.ts sees to it,
 * at the top of a page).
 */
export function spaceBefore(type: ElementType, previous: ElementType | null): number {
  if (previous === null) return 0;
  if (type === "scene" || type === "shot") return 2;
  if ((type === "parenthetical" || type === "dialogue") && SPEECH.has(previous)) return 0;
  return 1;
}

/** What opens a script, or a sequence after a FADE OUT. */
const OPENING = /^\s*(fade (in|up)|open(ing)? (in|on))\b/i;

/**
 * The transitions that sit at the left margin, where action goes: the one
 * that opens the script, whatever it says, and FADE IN: (or FADE UP:, OPEN
 * ON:, OPEN IN:) wherever it is. "Screenplays traditionally start with FADE
 * IN in the upper left hand corner of the first page" (Wikibooks, Screenplay
 * Format); Final Draft's help shows how to put it there.
 */
export function atLeft(lines: Script): Set<number> {
  const out = new Set<number>();
  // The first line with anything in it, or a transition before that still being typed.
  const first = lines.findIndex((l) => !isBlank(l) || l.type === "transition");
  lines.forEach((l, i) => {
    if (l.type === "transition" && (i === first || OPENING.test(l.text))) out.add(i);
  });
  return out;
}

/** A line's text as it's shown and printed (capitals where the element calls for them). */
export const shown = (line: ScriptLine) => (ELEMENT[line.type].caps ? line.text.toUpperCase() : line.text);

export const isBlank = (line: ScriptLine) => line.text.trim() === "";

/** Text and how it's marked, a digit a character. */
export interface MarkedText {
  text: string;
  style: string;
}

/** A line's text as it's printed (in capitals where the element calls for them, a parenthetical in its brackets), and how that's marked. */
export function printed(line: ScriptLine): MarkedText {
  const m = marksOf(line);
  if (line.type === "parenthetical" && line.text.trim()) {
    const t = line.text.trim();
    const lead = line.text.length - line.text.trimStart().length;
    return { text: inParens(line.text), style: (t.startsWith("(") ? "" : "0") + m.slice(lead, lead + t.length) + (t.endsWith(")") ? "" : "0") };
  }
  const text = shown(line);
  if (text.length === m.length) return { text, style: m };
  // Some letters have more than one for a capital (ß has SS): each is marked as the letter was.
  let style = "";
  let at = 0;
  for (const c of line.text) {
    style += m[at].repeat(c.toUpperCase().length);
    at += c.length;
  }
  return { text, style: fitted(style, text.length) };
}

/** Marked text without the spaces at its start (`start`) and end. */
export function trimMarked(t: MarkedText, start = true): MarkedText {
  const lead = start ? t.text.length - t.text.trimStart().length : 0;
  const text = start ? t.text.trim() : t.text.trimEnd();
  return { text, style: fitted(t.style.slice(lead), text.length) };
}

/** The script has nothing written in it. */
export const isEmptyScript = (lines: Script) => lines.every(isBlank);

/** A new project's script: one empty scene heading, ready to type. */
export const emptyScript = (): ScriptLine[] => [{ type: "scene", text: "" }];

/** All in one pair of brackets: "(beat)", but not "(beat) and (then)". */
function isBracketed(text: string): boolean {
  if (!/^\(.*\)$/s.test(text)) return false;
  let depth = 0;
  for (let i = 0; i < text.length - 1; i++) {
    depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    if (depth === 0) return false;
  }
  return true;
}

/** A parenthetical's text in its brackets, adding any it was typed without. */
export function inParens(text: string): string {
  const t = text.trim();
  return `${t.startsWith("(") ? "" : "("}${t}${t.endsWith(")") ? "" : ")"}`;
}

export const hasLetters = (t: string) => /\p{L}/u.test(t);

/** All capitals, with at least one letter: "CUT TO:". */
export const isCaps = (t: string) => hasLetters(t) && t === t.toUpperCase();

// ---------- Characters ----------

/** The name a character line speaks as, without its extension: "MAYA (V.O.)" → "MAYA". */
export const speakerName = (text: string) => text.replace(/\(.*$/s, "").trim().toUpperCase();

/** Already says it continues: (CONT'D), (CONT’D), (CONT.)... */
const SAYS_CONTINUED = /\(\s*CONT(?:'|’|\.|INU)/i;

/** What's added after a character's name where they go on speaking. */
export const CONTINUED = "(CONT'D)";

/** A character's name saying they go on speaking: "MAYA (CONT'D)". As it is, if it says so already. */
export const asContinued = (name: string) => (SAYS_CONTINUED.test(name) ? name : `${name} ${CONTINUED}`);

/**
 * The character lines that get an automatic (CONT'D): the same character
 * speaking again in a scene, with no one else speaking in between. A
 * character line that already says so gets no second one.
 */
export function continuedLines(lines: Script): Set<number> {
  const result = new Set<number>();
  let last: string | null = null;
  lines.forEach((line, i) => {
    if (line.type === "scene") last = null;
    if (line.type !== "character") return;
    const name = speakerName(line.text);
    if (!name) return;
    if (name === last && !SAYS_CONTINUED.test(line.text)) result.add(i);
    last = name;
  });
  return result;
}

// ---------- Positions ----------

/** A place in the script: a line, and a character offset in its text. */
export interface Pos {
  line: number;
  offset: number;
}

/** A selection: where it started and where it ends (the caret). Collapsed when they're the same. */
export interface Sel {
  anchor: Pos;
  focus: Pos;
}

export const caretAt = (line: number, offset: number): Sel => ({ anchor: { line, offset }, focus: { line, offset } });

export const comparePos = (a: Pos, b: Pos) => a.line - b.line || a.offset - b.offset;

export const isCollapsed = (s: Sel) => comparePos(s.anchor, s.focus) === 0;

/**
 * A selection's start and end, in order.
 */
export function ordered(s: Sel): [Pos, Pos] {
  return comparePos(s.anchor, s.focus) <= 0 ? [s.anchor, s.focus] : [s.focus, s.anchor];
}

/**
 * The first and last lines a selection covers. One that ends at the very
 * start of a line (as a triple-click or Shift+↓ leaves it) has none of that
 * line's text, so it doesn't cover it.
 */
export function linesOf(s: Sel): [number, number] {
  const [start, end] = ordered(s);
  return [start.line, end.offset === 0 && end.line > start.line ? end.line - 1 : end.line];
}

/** The line of a selection whose element counts as its own: the one its caret's in, if it covers any of that (see linesOf). */
export function lineAt(s: Sel): number {
  const [from, to] = linesOf(s);
  return Math.max(from, Math.min(to, s.focus.line));
}

/** A position kept inside the script. */
export function clampPos(lines: Script, p: Pos): Pos {
  const line = Math.max(0, Math.min(lines.length - 1, p.line));
  return { line, offset: Math.max(0, Math.min(lines[line].text.length, p.offset)) };
}

export const clampSel = (lines: Script, s: Sel): Sel => ({ anchor: clampPos(lines, s.anchor), focus: clampPos(lines, s.focus) });

// ---------- Edits ----------

/** New lines (the same array if nothing changed) and where the caret goes. */
export interface Edited {
  lines: Script;
  caret: Pos;
}

/**
 * Replace the text between two positions with `pieces`: a string goes into
 * the line at `start`; lines (a paste) are put in, the first joining the
 * text before `start` and the last the text after `end`. A pasted line
 * keeps its own element where it starts a line (the first) or ends one (the
 * last); joined to text already there, it takes that line's element.
 *
 * A range that ends at the very start of a line (a whole line, selected
 * with a triple-click or Shift+↓) takes in the line break before it but
 * none of that line. Text typed or pasted over it leaves the break, so the
 * line after stays as it was; deleting the range, or lines ending with a
 * break of their own (copied the same way), take the break with them. Where
 * all of the first line goes, what's left of the last keeps its element.
 */
export function replace(lines: Script, start: Pos, end: Pos, pieces: string | readonly ScriptLine[], mark?: number): Edited {
  const inserted = typeof pieces === "string" ? pieces : (pieces[pieces.length - 1]?.text ?? "");
  if (end.offset === 0 && end.line > start.line && inserted !== "") end = { line: end.line - 1, offset: lines[end.line - 1].text.length };
  const first = lines[start.line];
  const last = lines[end.line];
  const before = first.text.slice(0, start.offset);
  const after = last.text.slice(end.offset);
  const beforeMarks = marksOf(first).slice(0, start.offset);
  const afterMarks = marksOf(last).slice(end.offset);
  const head = lines.slice(0, start.line);
  const tail = lines.slice(end.line + 1);
  const startsLine = before.trim() === "";
  const endsLine = after.trim() === "";

  if (typeof pieces === "string" || pieces.length === 1) {
    const text = typeof pieces === "string" ? pieces : pieces[0].text;
    // Text typed is marked as the text it's typed after, unless it's said how.
    const marks = typeof pieces === "string" ? String(mark ?? markAt(first, start.offset)).repeat(text.length) : marksOf(pieces[0]);
    const type =
      text === "" && startsLine && end.line > start.line ? last.type : typeof pieces !== "string" && startsLine && endsLine ? pieces[0].type : first.type;
    const line = lineOf(type, before + text + after, beforeMarks + marks + afterMarks);
    const caret = { line: start.line, offset: before.length + text.length };
    if (start.line === end.line && line.text === first.text && line.type === first.type && marksOf(line) === marksOf(first)) return { lines, caret };
    return { lines: [...head, line, ...tail], caret };
  }

  // An empty first or last piece is only a line break: the line it's in is the one already there.
  const n = pieces.length;
  const top = lineOf(startsLine && pieces[0].text !== "" ? pieces[0].type : first.type, before + pieces[0].text, beforeMarks + marksOf(pieces[0]));
  const bottom = lineOf(endsLine && pieces[n - 1].text !== "" ? pieces[n - 1].type : last.type, pieces[n - 1].text + after, marksOf(pieces[n - 1]) + afterMarks);
  return {
    lines: [...head, top, ...pieces.slice(1, n - 1).map((p) => lineOf(p.type, p.text, p.style)), bottom, ...tail],
    caret: { line: start.line + n - 1, offset: pieces[n - 1].text.length },
  };
}

/** The text between two positions, as lines (the first and last only partly, if the selection starts or ends inside them). */
export function slice(lines: Script, start: Pos, end: Pos): ScriptLine[] {
  const out: ScriptLine[] = [];
  for (let i = start.line; i <= end.line; i++) {
    const line = lines[i];
    const from = i === start.line ? start.offset : 0;
    const to = i === end.line ? end.offset : line.text.length;
    out.push(lineOf(line.type, line.text.slice(from, to), marksOf(line).slice(from, to)));
  }
  return out;
}

/**
 * Enter at `at`: split the line there. At the end of a line, the new line is
 * the element that usually comes next (after a character, dialogue); in the
 * middle, both halves stay the element they were; at the start of a
 * non-empty line, an empty line of the same element goes in above it and
 * the caret stays with the text. `same` (Shift+Enter): always the same element.
 */
export function splitLine(lines: Script, at: Pos, same = false): Edited {
  const line = lines[at.line];
  const head = lines.slice(0, at.line);
  const tail = lines.slice(at.line + 1);
  let text = line.text;
  let marks = marksOf(line);
  let offset = at.offset;
  // In a parenthetical, Enter just before its closing bracket ends it.
  if (line.type === "parenthetical" && text.endsWith(")") && offset === text.length - 1) offset = text.length;
  // Ending a parenthetical typed without its closing bracket closes it.
  if (line.type === "parenthetical" && offset === text.length && text.startsWith("(") && !text.endsWith(")")) {
    text += ")";
    marks += "0";
    offset = text.length;
  }

  if (offset === 0 && text !== "") {
    return { lines: [...head, { type: line.type, text: "" }, line, ...tail], caret: { line: at.line + 1, offset: 0 } };
  }
  const atEnd = text.slice(offset).trim() === "";
  const type = same || !atEnd ? line.type : ELEMENT[line.type].next;
  const keptText = atEnd ? text.slice(0, offset).trimEnd() : text.slice(0, offset);
  const kept = keptText === line.text ? line : lineOf(line.type, keptText, marks.slice(0, keptText.length));
  return {
    lines: [...head, kept, atEnd ? { type, text: "" } : lineOf(type, text.slice(offset), marks.slice(offset)), ...tail],
    caret: { line: at.line + 1, offset: 0 },
  };
}

/**
 * Backspace at the start of a line: join it to the line before. An empty
 * line before just goes; otherwise the joined line is the earlier one's element.
 */
export function joinWithPrevious(lines: Script, index: number): Edited | null {
  if (index <= 0) return null;
  const prev = lines[index - 1];
  const line = lines[index];
  if (prev.text === "") {
    return { lines: [...lines.slice(0, index - 1), ...lines.slice(index)], caret: { line: index - 1, offset: 0 } };
  }
  if (line.text === "") {
    return { lines: [...lines.slice(0, index), ...lines.slice(index + 1)], caret: { line: index - 1, offset: prev.text.length } };
  }
  return {
    lines: [...lines.slice(0, index - 1), lineOf(prev.type, prev.text + line.text, marksOf(prev) + marksOf(line)), ...lines.slice(index + 1)],
    caret: { line: index - 1, offset: prev.text.length },
  };
}

/** Delete at the end of a line: join the next line to it (an empty line just goes). */
export function joinWithNext(lines: Script, index: number): Edited | null {
  if (index >= lines.length - 1) return null;
  const line = lines[index];
  const next = lines[index + 1];
  if (line.text === "") {
    return { lines: [...lines.slice(0, index), ...lines.slice(index + 1)], caret: { line: index, offset: 0 } };
  }
  return {
    lines: [...lines.slice(0, index), lineOf(line.type, line.text + next.text, marksOf(line) + marksOf(next)), ...lines.slice(index + 2)],
    caret: { line: index, offset: line.text.length },
  };
}

/**
 * Make lines `from`..`to` an element. A line becoming a parenthetical gets
 * brackets round it, and one that stops being one loses them: `shift` says
 * how far that moved the text of each line, so the caret can follow.
 */
export function setElement(lines: Script, from: number, to: number, type: ElementType): { lines: Script; shift: Map<number, number> } {
  const shift = new Map<number, number>();
  if (lines.slice(from, to + 1).every((l) => l.type === type)) return { lines, shift };
  const next = lines.map((line, i) => {
    if (i < from || i > to || line.type === type) return line;
    let text = line.text;
    let marks = marksOf(line);
    if (type === "parenthetical" && !text.trimStart().startsWith("(")) {
      text = `(${text})`;
      marks = `0${marks}0`;
      shift.set(i, 1);
    } else if (line.type === "parenthetical" && isBracketed(text)) {
      text = text.slice(1, -1);
      marks = marks.slice(1, -1);
      shift.set(i, -1);
    }
    return lineOf(type, text, marks);
  });
  return { lines: next, shift };
}

/** The element after (or, `step` -1, before) this one, in the toolbar's order: what Tab and Shift+Tab change a line to. */
export function cycleElement(type: ElementType, step: 1 | -1): ElementType {
  const i = ELEMENTS.indexOf(type);
  return ELEMENTS[(i + step + ELEMENTS.length) % ELEMENTS.length];
}

/** A line of action that starts like a scene heading ("int. ", "EXT.", "I/E ") is one. */
export const looksLikeSceneHeading = (text: string) => /^(?:int|ext|est|i\/e|int\.?\/ext)[. ]/i.test(text);

// ---------- Reading and writing ----------

/** Lines as saved (in a file, or copied), forgivingly: anything that isn't a line is left out. */
export function readLines(data: unknown): ScriptLine[] {
  return list(data)
    .filter(isObject)
    .map((l) =>
      lineOf(
        ELEMENTS.includes(l.type as ElementType) ? (l.type as ElementType) : "action",
        // One element is one line of text: a line break inside one would make two.
        newlines(str(l.text)).replace(/\n/g, " "),
        typeof l.style === "string" && /^[0-7]*$/.test(l.style) ? l.style : undefined,
      ),
    );
}

/** A script as saved, forgivingly (see readLines): there's always at least one line. */
export function readScript(data: unknown): ScriptLine[] {
  const lines = readLines(data);
  return lines.length ? lines : emptyScript();
}

/** Text from elsewhere, to go in a line. Tabs become spaces: Tab changes the element instead. */
export const plainText = (text: string) => seen(text).replace(/\t/g, "    ").replace(/\u00a0/g, " ");

/** Plain text as lines of one element, one per line of text, leaving out blank lines. */
export function textToLines(text: string, type: ElementType): ScriptLine[] {
  return newlines(text)
    .split(/[\n\f]/)
    .map((t) => plainText(t).trimEnd())
    .filter((t) => t.trim())
    .map((t) => ({ type, text: t }));
}

/** Lines as plain text, as they'd read on the page: capitals where shown, a blank line between elements as on the page. */
export function linesToText(lines: Script): string {
  let out = "";
  let prev: ElementType | null = null;
  for (const line of lines) {
    if (prev !== null) out += "\n" + "\n".repeat(spaceBefore(line.type, prev));
    out += line.type === "parenthetical" && line.text.trim() ? inParens(line.text) : shown(line);
    prev = line.type;
  }
  return out;
}

/**
 * Where each element sits on the script's page, for the stylesheet: on
 * screen, inside a box that starts 1.5in from the page's left edge (with
 * capitals left to the stylesheet, so the text stays as typed); printed,
 * from the page's edge (the text already in capitals), with (MORE) where
 * a character's name goes.
 */
export function elementStyles(scope: string, print = false): string {
  // On screen, a pixel wider than its characters: a browser rounds up the width of each stretch of
  // bold or italic, which is enough to push the last word off a row that's full, as it isn't printed.
  const column = ({ left, width, right }: { left: number; width: number; right?: boolean }) =>
    print
      ? [`margin-left: ${left}ch`, `width: ${width}ch`]
      : [`margin-left: ${right ? `calc(${left - PAGE.left}ch - 1px)` : `${left - PAGE.left}ch`}`, `width: calc(${width}ch + 1px)`];
  const rules = ELEMENTS.map((type) => {
    const e = ELEMENT[type];
    const r = column(e);
    if (e.right) r.push("text-align: right");
    if (e.caps && !print) r.push("text-transform: uppercase");
    return `${scope} [data-type="${type}"] { ${r.join("; ")}; }`;
  });
  if (print) rules.push(`${scope} [data-type="more"] { margin-left: ${ELEMENT.character.left}ch; }`);
  // A transition at the left margin where action goes (printed, its rows are laid out as action's already).
  else rules.push(`${scope} [data-type="transition"][data-at-left] { ${column(ELEMENT.action).join("; ")}; text-align: left; }`);
  return rules.join("\n");
}
