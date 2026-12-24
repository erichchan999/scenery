// The Script tab's editor: one contenteditable element, a <div class="ln">
// per line of the script. See SCOPE.md, "Writing a script".
//
// Typing inside a line is left to the browser (so input methods, spelling
// suggestions and the caret all behave as usual), and the line's new text is
// read back from the page. Anything that would change the lines themselves
// (Enter, joining two lines, a selection across lines, pasting, cutting) is
// stopped and done instead by the pure edits in script.ts, and the page is
// brought in line with their result. Preact never touches what's in here.

import { signal } from "@preact/signals";
import {
  BOLD,
  ELEMENT,
  ELEMENTS,
  ITALIC,
  UNDERLINE,
  allMarked,
  lineOf,
  markAt,
  markClass,
  markText,
  marksOf,
  runsOf,
  atLeft,
  caretAt,
  clampSel,
  comparePos,
  continuedLines,
  cycleElement,
  isCollapsed,
  joinWithNext,
  joinWithPrevious,
  lineAt,
  linesOf,
  looksLikeSceneHeading,
  ordered,
  plainText,
  replace,
  setElement,
  slice,
  splitLine,
  textToLines,
  type ElementType,
  type Pos,
  type Script,
  type ScriptLine,
  type Sel,
} from "./script";
import { completionFor, type Completion } from "./scriptComplete";
import { composing, elementKey, historyKey, shortcutKey, textAt } from "./dom";
import { newlines } from "./read";
import { readClip, writeClip } from "./scriptClip";

/** What the editor needs from the rest of the app. */
export interface EditorOwner {
  /** The script changed. Changes with the same `key` in quick succession (typing in one line) are one undo step. */
  edit(lines: Script, before: Sel | null, after: Sel | null, key?: string): void;
  undo(): void;
  redo(): void;
  /** The caret moved, or the selection changed. */
  selected(sel: Sel): void;
  /** A key pressed in the script, before the editor's own: true if it was dealt with. */
  keyDown?(e: KeyboardEvent): boolean;
  /** Something was about to change the text while it can't be changed (a locked draft). */
  refused?(): void;
}

/** How an editor is set up: the Script tab's, or a few lines of it to change (a suggested edit). */
export interface EditorOptions {
  /** Its class, for the stylesheet: "script-text" by default. */
  className?: string;
  /** What it's called, for a screen reader: "Script" by default. */
  label?: string;
  /** Offer ways to finish a line (names, times of day) as it's typed: on by default. */
  completions?: boolean;
}

/** Where the text goes over to a new page: a line, a character of it (0 for its start), and how far down that page's text starts, in lines (em) from the top of the pages. */
export interface PageBreak {
  line: number;
  at: number;
  top: number;
}

/** Where a popup goes: just below a spot in the text, in window coordinates. */
export interface PopupAt {
  x: number;
  y: number;
}

/** The element picker, open on an empty line after Enter. */
export interface PickerState extends PopupAt {
  line: number;
  active: number;
  /** The editor it's for. */
  editor: ScriptEditor;
}

/** The list of ways to finish the line, open while typing at its end. */
export interface CompletionState extends Completion, PopupAt {
  line: number;
  active: number;
  /** The editor it's for. */
  editor: ScriptEditor;
}

export const picker = signal<PickerState | null>(null);
export const completion = signal<CompletionState | null>(null);

/** A line's text as the page has it. */
const textOf = (el: HTMLElement) => (el.textContent ?? "").replace(/\u00a0/g, " ");

/** A line's text on the page: plain text, with the marked runs in spans saying how. */
function drawn(text: string, style: string | undefined): Node[] {
  return runsOf(text, style).map((r) => {
    if (r.mark === 0) return document.createTextNode(r.text);
    const span = document.createElement("span");
    span.className = markClass(r.mark);
    span.dataset.mark = String(r.mark);
    span.textContent = r.text;
    return span;
  });
}

/** How a line's text is marked on the page: a digit a character, from the spans it's in. */
function marksOn(el: HTMLElement): string {
  let out = "";
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
    const span = t.parentElement?.closest<HTMLElement>("[data-mark]");
    out += (span && el.contains(span) ? (span.dataset.mark ?? "0") : "0").repeat(t.data.length);
  }
  return out;
}

/**
 * Formatting the browser put in a line itself (as Chrome may, typing where
 * bold text was just deleted): not how the line is marked, so it's drawn again.
 */
const stray = (el: HTMLElement) => el.querySelector(":scope *:not([data-mark]):not(.page-turn):not(br)") !== null;

/** Where a line goes over to a new page straight after this text (inside a marked run, or past its end), that page's turn. */
function turnAfter(t: Text, line: Node): HTMLElement | null {
  let n: Node = t;
  while (!n.nextSibling && n.parentNode && n.parentNode !== line) n = n.parentNode;
  let s = n.nextSibling;
  while (s instanceof HTMLElement && !s.classList.contains("page-turn") && s.firstChild) s = s.firstChild;
  return s instanceof HTMLElement && s.classList.contains("page-turn") ? s : null;
}

/** Where the character before or after `at` starts (a surrogate pair is one character). */
function step(text: string, at: number, back: boolean): number {
  const pair = (i: number) => /[\ud800-\udbff]/.test(text[i] ?? "") && /[\udc00-\udfff]/.test(text[i + 1] ?? "");
  return back ? at - (at >= 2 && pair(at - 2) ? 2 : 1) : at + (pair(at) ? 2 : 1);
}

/** The lines with line `i`, just typed in, a scene heading if it's action that now starts like one (INT. or EXT.); `was` is that line before. */
function asHeading(lines: Script, i: number, was: ScriptLine): Script {
  const line = lines[i];
  if (line.type !== "action" || !looksLikeSceneHeading(line.text) || looksLikeSceneHeading(was.text)) return lines;
  return lines.map((l, k) => (k === i ? lineOf("scene", l.text, l.style) : l));
}

/** Keys that do nothing by themselves. */
const MODIFIERS = new Set(["Shift", "CapsLock", "Control", "Alt", "AltGraph", "Meta"]);

/** How much of a line's text comes before a node in it. */
function textBefore(el: HTMLElement, node: Node): number {
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEndBefore(node);
  return r.toString().length;
}

export class ScriptEditor {
  /** The lines as drawn. Between typing and the input event that follows it, the page is ahead of these. */
  lines: Script = [];
  readonly root: HTMLElement;
  private els: HTMLElement[] = [];
  private current: HTMLElement | null = null;
  /** The selection before what the browser's typing or deleting itself, for undo to put back. */
  private before: Sel | null = null;
  /** The line and text whose completions Esc closed: they stay closed until it changes. */
  private dismissed: { line: number; text: string } | null = null;
  private readonly owner: EditorOwner;
  /** The selection last seen in the script, for when the keyboard is elsewhere. */
  private lastSel: Sel | null = null;
  /** An input method is composing text: the page mustn't change under it. */
  private composing = false;
  /** The lines whose margins push them over to a new page. */
  private pushed = new Set<HTMLElement>();
  private readonly completions: boolean;
  /** Bold, italic or underline turned on or off with nothing selected: for what's typed next, there. */
  private pending: { at: Pos; mark: number } | null = null;
  /** Where an input method is composing, if what it types there is to be marked otherwise than the page has it (done once it's finished); `over` something selected, which has gone. */
  private composed: { at: Pos; mark: number; over: boolean } | null = null;
  /** The text can't be changed (a locked draft): it can still be selected, and copied. */
  private locked = false;

  constructor(holder: HTMLElement, owner: EditorOwner, options: EditorOptions = {}) {
    this.owner = owner;
    this.completions = options.completions ?? true;
    const root = document.createElement("div");
    root.className = options.className ?? "script-text";
    root.contentEditable = "true";
    root.spellcheck = true;
    root.setAttribute("role", "textbox");
    root.setAttribute("aria-multiline", "true");
    root.setAttribute("aria-label", options.label ?? "Script");
    root.translate = false;
    holder.append(root);
    this.root = root;

    root.addEventListener("compositionstart", this.onComposing);
    root.addEventListener("compositionend", () => {
      this.setComposing(false);
      // Typed with an input method while the text can't change: it goes again (see onInput).
      if (this.locked) this.owner.refused?.();
    });
    root.addEventListener("keydown", this.onKeyDown);
    root.addEventListener("beforeinput", this.onBeforeInput);
    root.addEventListener("input", this.onInput);
    root.addEventListener("compositionend", this.onInput);
    root.addEventListener("copy", this.onCopy);
    root.addEventListener("cut", this.onCut);
    root.addEventListener("paste", this.onPaste);
    root.addEventListener("dragstart", this.stop);
    root.addEventListener("drop", this.stop);
    root.addEventListener("blur", this.noteCaret); // to come back to
    root.addEventListener("blur", this.closePopups);
    document.addEventListener("selectionchange", this.onSelectionChange);
  }

  /** Let the text be changed, or not (a locked draft). */
  setLocked(on: boolean) {
    this.locked = on;
    this.root.setAttribute("aria-readonly", String(on));
    if (on) this.closePopups();
  }

  destroy() {
    document.removeEventListener("selectionchange", this.onSelectionChange);
    this.closePopups();
    this.root.remove();
  }

  /** How Ctrl+B (say), just pressed with nothing selected, said what's typed next there is to be marked; null if it didn't. */
  private pendingAt(sel: Sel): number | null {
    const p = this.pending;
    return p && isCollapsed(sel) && comparePos(p.at, sel.focus) === 0 ? p.mark : null;
  }

  /** How what's typed at a caret, or over what's selected, is marked: as the text it's typed after, or as Ctrl+B (say) just said; over a selection, as what it starts with. */
  private typedMark(from: Pos, to: Pos): number {
    const line = this.lines[from.line];
    const first = comparePos(from, to) === 0 ? undefined : marksOf(line)[from.offset];
    return this.pendingAt({ anchor: from, focus: to }) ?? Number(first ?? markAt(line, from.offset));
  }

  /** The popups open, if they're this editor's. */
  private get picker() {
    const p = picker.value;
    return p?.editor === this ? p : null;
  }
  private get completion() {
    const c = completion.value;
    return c?.editor === this ? c : null;
  }

  // ---------- Drawing ----------

  /**
   * Bring the page in line with `lines`. Lines are compared by identity (an
   * edit reuses every line it doesn't change), and a line's text is only
   * written if it differs from the page's, so the caret isn't disturbed.
   */
  render(lines: Script) {
    if (!this.intact()) this.rebuild();
    if (lines === this.lines) return;
    const old = this.lines;
    let start = 0;
    const shortest = Math.min(old.length, lines.length);
    while (start < shortest && old[start] === lines[start]) start++;
    let endOld = old.length;
    let endNew = lines.length;
    while (endOld > start && endNew > start && old[endOld - 1] === lines[endNew - 1]) {
      endOld--;
      endNew--;
    }
    const reused = this.els.slice(start, endOld);
    const after = this.els[endOld] ?? null;
    const middle: HTMLElement[] = [];
    for (let i = start; i < endNew; i++) {
      const el = reused.shift() ?? this.root.insertBefore(this.make(), after);
      this.fill(el, lines[i]);
      middle.push(el);
    }
    for (const el of reused) el.remove();
    this.els.splice(start, endOld - start, ...middle);
    this.lines = lines;
    this.decorate();
  }

  /** The page's lines are still the ones this drew, in order. */
  private intact() {
    const kids = this.root.children;
    if (kids.length !== this.els.length) return false;
    for (let i = 0; i < kids.length; i++) if (kids[i] !== this.els[i]) return false;
    return this.root.childNodes.length === kids.length;
  }

  /** Draw every line afresh (the browser changed the page in a way it shouldn't have). */
  private rebuild() {
    this.els = this.lines.map((line) => this.fill(this.make(), line));
    this.root.replaceChildren(...this.els);
    this.current = null;
    this.decorate();
  }

  private make() {
    const el = document.createElement("div");
    el.className = "ln";
    return el;
  }

  private fill(el: HTMLElement, line: ScriptLine): HTMLElement {
    if (el.dataset.type !== line.type) {
      el.dataset.type = line.type;
      el.dataset.name = ELEMENT[line.type].name;
      // Names and headings in capitals aren't words a spelling checker knows.
      el.spellcheck = !ELEMENT[line.type].caps;
    }
    if (textOf(el) !== line.text || marksOn(el) !== marksOf(line) || (line.text === "" && !el.querySelector("br")) || stray(el)) {
      if (line.text === "") el.replaceChildren(document.createElement("br"));
      else el.replaceChildren(...drawn(line.text, line.style));
    }
    el.classList.toggle("empty", line.text === "");
    return el;
  }

  /** What the lines around a line decide: an automatic (CONT'D) after a character's name, a transition at the left margin. */
  private decorate() {
    const continued = continuedLines(this.lines);
    const left = atLeft(this.lines);
    this.els.forEach((el, i) => {
      if (el.hasAttribute("data-contd") !== continued.has(i)) el.toggleAttribute("data-contd", continued.has(i));
      if (el.hasAttribute("data-at-left") !== left.has(i)) el.toggleAttribute("data-at-left", left.has(i));
    });
  }

  // ---------- Pages ----------

  /**
   * Push the text down onto the pages, each break to its `top` (never up).
   * At a line's start, the line's margin does it; inside a line, an empty
   * block put in its text (which nothing reads: the line's text is the same).
   * Returns where the text above each break ends, in lines (em) from the top
   * of `origin`; null while an input method is composing.
   */
  layOutPages(breaks: readonly PageBreak[], origin: HTMLElement): number[] | null {
    if (this.composing) return null;
    const sel = this.selection();
    // First, laid out as if there were no pages: the margins the stylesheet gives, the blocks empty.
    for (const el of this.pushed) el.style.marginTop = "";
    this.pushed.clear();
    const inside = new Map<HTMLElement, number[]>();
    for (const b of breaks) {
      const el = this.els[b.line];
      if (el && b.at > 0 && b.at < this.lines[b.line].text.length) inside.set(el, [...(inside.get(el) ?? []), b.at]);
    }
    const had = new Set(Array.from(this.root.querySelectorAll(".page-turn"), (t) => t.closest<HTMLElement>(".ln")));
    const turns = new Map<string, HTMLElement>();
    for (const el of new Set([...had, ...inside.keys()])) {
      if (!el) continue;
      const want = inside.get(el) ?? [];
      let now = Array.from(el.querySelectorAll<HTMLElement>(".page-turn"));
      if (now.length !== want.length || now.some((t, i) => textBefore(el, t) !== want[i])) {
        now.forEach((t) => t.remove());
        el.normalize();
        now = want.map((at) => this.turnAt(el, at));
      }
      now.forEach((t, i) => {
        t.style.height = "";
        turns.set(`${this.els.indexOf(el)}:${want[i]}`, t);
      });
    }

    const em = parseFloat(getComputedStyle(this.root).fontSize) || 16;
    const top = origin.getBoundingClientRect().top;
    const found = breaks.map((b) => {
      const turn = turns.get(`${b.line}:${b.at}`);
      if (turn) return { turn, end: (turn.getBoundingClientRect().top - top) / em, margin: 0 };
      const el = this.els[b.line];
      if (!el) return null;
      const margin = (parseFloat(getComputedStyle(el).marginTop) || 0) / em;
      return { el, end: (el.getBoundingClientRect().top - top) / em - margin, margin };
    });

    // What's selected stays selected: Safari loses its place in text that's cut in two or put back
    // together. (And a caret where a line now goes over to the next page is on that page: see pointOf.)
    if (sel) this.setSelection(sel);

    // Then each break pushed down to its page, everything after it going down with it.
    let shift = 0;
    return found.map((f, i) => {
      if (!f) return NaN;
      const end = f.end + shift;
      const space = Math.max(0, breaks[i].top - end);
      if (f.turn) f.turn.style.height = `${space}em`;
      else {
        f.el.style.marginTop = `${space}em`;
        this.pushed.add(f.el);
      }
      shift += space - f.margin;
      return end;
    });
  }

  /** Put an empty block in a line's text, before its `at`th character. */
  private turnAt(el: HTMLElement, at: number): HTMLElement {
    const turn = document.createElement("span");
    turn.className = "page-turn";
    turn.contentEditable = "false";
    let left = at;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
      if (left < t.data.length) {
        const after = left > 0 ? t.splitText(left) : t;
        after.before(turn);
        return turn;
      }
      left -= t.data.length;
    }
    el.append(turn);
    return turn;
  }

  /** Put the caret in the text nearest a point on the screen: a click on the page beside the text, or below it. */
  selectNear(x: number, y: number) {
    if (this.lines.length === 0) return;
    const box = this.root.getBoundingClientRect();
    const last = this.lines.length - 1;
    let pos: Pos | null = y > box.bottom ? { line: last, offset: this.lines[last].text.length } : null;
    if (!pos) {
      const at = textAt({ x: Math.min(Math.max(x, box.left + 1), box.right - 1), y: Math.min(Math.max(y, box.top + 1), box.bottom - 1) });
      pos = at && this.posOf(at.node, at.offset);
    }
    this.select(caretAt(pos?.line ?? last, pos?.offset ?? 0), false);
  }

  // ---------- Positions ----------

  /** Where a point on the page is in the script; null outside it. */
  private posOf(node: Node, offset: number): Pos | null {
    if (node === this.root) {
      if (this.els.length === 0) return null;
      if (offset >= this.els.length) return { line: this.els.length - 1, offset: this.lines[this.els.length - 1]?.text.length ?? 0 };
      return { line: offset, offset: 0 };
    }
    if (!this.root.contains(node)) return null;
    let el: Node = node;
    while (el.parentNode !== this.root) el = el.parentNode!;
    const line = this.els.indexOf(el as HTMLElement);
    if (line < 0) return null;
    const r = document.createRange();
    r.setStart(el, 0);
    r.setEnd(node, offset);
    return { line, offset: r.toString().length };
  }

  /**
   * The text from one place in the script to another, on the page: for
   * marking it (a comment's). Once the page is drawn again it may have new
   * text, so it's to be asked for again then.
   */
  rangeOf(from: Pos, to: Pos): Range | null {
    if (!this.els[from.line] || !this.els[to.line]) return null;
    const r = document.createRange();
    const [sn, so] = this.pointOf(from);
    const [en, eo] = this.pointOf(to);
    r.setStart(sn, so);
    r.setEnd(en, eo);
    return r;
  }

  /** How far down the window a place in the script is: the top of its line of text there. */
  topOf(p: Pos): number | null {
    const el = this.els[p.line];
    if (!el) return null;
    const rect = this.rangeOf(p, p)?.getClientRects()[0];
    // An empty line (nothing drawn to measure): the line's own top.
    return rect && (rect.height > 0 || rect.x !== 0) ? rect.top : el.getBoundingClientRect().top;
  }

  /** The point on the page of a place in the script. */
  private pointOf(p: Pos): [Node, number] {
    const el = this.els[p.line];
    let left = p.offset;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last: Text | null = null;
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
      // Where the line goes over to the next page, the place is on that page: after the break.
      const turns = left === t.data.length && turnAfter(t, el) !== null;
      if (left <= t.data.length && !turns) return [t, left];
      left -= t.data.length;
      last = t;
    }
    return last ? [last, last.data.length] : [el, 0];
  }

  /** The selection, if it's in the script. */
  selection(): Sel | null {
    const s = window.getSelection();
    if (!s || s.rangeCount === 0 || !s.anchorNode || !s.focusNode) return null;
    const anchor = this.posOf(s.anchorNode, s.anchorOffset);
    const focus = this.posOf(s.focusNode, s.focusOffset);
    return anchor && focus ? { anchor, focus } : null;
  }

  /** Both ends of the selection are inside lines' text (not between lines, as Ctrl+A leaves them). */
  private selectionInLines() {
    const s = window.getSelection();
    const inLine = (n: Node | null | undefined) => !!n && n !== this.root && this.root.contains(n);
    return !!s && inLine(s.anchorNode) && inLine(s.focusNode);
  }

  /** Have the page's selection from one place in the script to another, if it isn't already. */
  private setSelection({ anchor, focus }: Sel) {
    const s = window.getSelection();
    const [an, ao] = this.pointOf(anchor);
    const [fn, fo] = this.pointOf(focus);
    if (s && (s.anchorNode !== an || s.anchorOffset !== ao || s.focusNode !== fn || s.focusOffset !== fo)) s.setBaseAndExtent(an, ao, fn, fo);
  }

  /** Select in the script (and give it the keyboard). */
  select(sel: Sel, scroll = true) {
    if (this.lines.length === 0) return;
    const s = clampSel(this.lines, sel);
    if (document.activeElement !== this.root) this.root.focus({ preventScroll: true });
    this.setSelection(s);
    this.markCurrent(s.focus.line);
    if (scroll) this.reveal(s.focus.line);
    this.noteCaret();
  }

  /** Note where the caret is, if it's moved: the browser says so a moment later, and only if it has on the page (not when a line above it has come or gone). */
  private noteCaret = () => {
    const sel = this.selection();
    const was = this.lastSel;
    if (sel && (!was || comparePos(was.anchor, sel.anchor) !== 0 || comparePos(was.focus, sel.focus) !== 0)) this.onSelectionChange();
  };

  /** Scroll a line into sight, if it's out of it. */
  private reveal(line: number) {
    this.els[line]?.scrollIntoView({ block: "nearest" });
  }

  /** Where on the screen a place in the text is: just below it. */
  private placeOf(p: Pos): PopupAt {
    const el = this.els[p.line];
    const [node, offset] = this.pointOf(p);
    let rect: DOMRect | undefined;
    if (node.nodeType === Node.TEXT_NODE) {
      const r = document.createRange();
      r.setStart(node, offset);
      r.setEnd(node, offset);
      rect = r.getClientRects()[0] ?? r.getBoundingClientRect();
    }
    const line = el.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0 && rect.x === 0)) rect = line;
    return { x: Math.round(rect.left), y: Math.round(Math.max(rect.bottom, line.top + 1)) };
  }

  private markCurrent(line: number) {
    const el = this.els[line] ?? null;
    if (el === this.current) return;
    this.current?.classList.remove("current");
    el?.classList.add("current");
    this.current = el;
  }

  // ---------- Making changes ----------

  /** Make an edit: draw it, put the caret where it goes, and pass it on to be kept (and undone). */
  private apply(lines: Script, caret: Pos | Sel, key?: string) {
    const before = this.selection();
    const sel = "line" in caret ? caretAt(caret.line, caret.offset) : caret;
    this.closePopups();
    this.render(lines);
    this.owner.edit(lines, before, sel, key);
    this.select(sel);
  }

  /** Make the lines selected an element, the selection following the text. */
  setElement(type: ElementType) {
    if (this.locked) return this.owner.refused?.();
    // From outside the script (Ctrl+1 on a button, say): where its caret last was.
    const sel = this.selection() ?? clampSel(this.lines, this.lastSel ?? caretAt(0, 0));
    const [from, to] = linesOf(sel);
    const { lines, shift } = setElement(this.lines, from, to, type);
    this.closePopups();
    if (lines === this.lines) return this.select(sel, false);
    const move = (p: Pos): Pos => ({ line: p.line, offset: Math.max(0, p.offset + (shift.get(p.line) ?? 0)) });
    this.apply(lines, { anchor: move(sel.anchor), focus: move(sel.focus) });
  }

  /**
   * Ctrl+B, Ctrl+I, Ctrl+U: mark the text selected bold, italic or
   * underlined (or, if it all is, not). With nothing selected, what's typed
   * next there.
   */
  toggleMark(bit: number) {
    if (this.locked) return this.owner.refused?.();
    const sel = this.selection();
    if (!sel) return;
    const [start, end] = ordered(sel);
    if (isCollapsed(sel)) {
      const now = this.pendingAt(sel) ?? markAt(this.lines[start.line], start.offset);
      this.pending = { at: start, mark: now ^ bit };
      return;
    }
    const lines = markText(this.lines, start, end, bit, !allMarked(this.lines, start, end, bit));
    if (lines !== this.lines) this.apply(lines, sel);
  }

  selectAll() {
    const last = this.lines.length - 1;
    this.select({ anchor: { line: 0, offset: 0 }, focus: { line: last, offset: this.lines[last].text.length } }, false);
  }

  /** Enter: a new line, of the element that usually comes next. On an empty line, choose its element instead. */
  private enter(same: boolean) {
    const sel = this.selection();
    if (!sel) return;
    let lines = this.lines;
    let at = sel.focus;
    const [start, end] = ordered(sel);
    if (start.line !== end.line) {
      // Over lines: a line break in place of what's selected, each side keeping its element.
      const r = replace(lines, start, end, [
        { type: lines[start.line].type, text: "" },
        { type: lines[end.line].type, text: "" },
      ]);
      return this.apply(r.lines, r.caret);
    }
    if (!isCollapsed(sel)) {
      ({ lines, caret: at } = replace(lines, start, end, ""));
    } else if (!same && lines[at.line].text.trim() === "") {
      return this.openPicker(at.line);
    }
    const r = splitLine(lines, at, same);
    this.apply(r.lines, r.caret);
  }

  /** Tab: the line (or every line selected) becomes the next element in the toolbar's order. */
  private cycle(back: boolean) {
    const sel = this.selection();
    if (!sel) return;
    this.setElement(cycleElement(this.lines[lineAt(sel)].type, back ? -1 : 1));
  }

  /** Characters that do more than type themselves; true if one was handled. */
  private special(text: string, sel: Sel): boolean {
    if (!isCollapsed(sel)) return false;
    const { line, offset } = sel.focus;
    const l = this.lines[line];
    // "(" on an empty line of dialogue starts a parenthetical, its closing bracket ready.
    if (text === "(" && l.type === "dialogue" && l.text.trim() === "") {
      const lines = this.lines.map((x, i) => (i === line ? { type: "parenthetical" as const, text: "()" } : x));
      this.apply(lines, { line, offset: 1 });
      return true;
    }
    // ")" just before a parenthetical's closing bracket steps over it.
    if (text === ")" && l.type === "parenthetical" && l.text.endsWith(")") && offset === l.text.length - 1) {
      this.select(caretAt(line, offset + 1));
      return true;
    }
    return false;
  }

  // ---------- Events ----------

  private stop = (e: Event) => e.preventDefault();

  private onKeyDown = (e: KeyboardEvent) => {
    if (composing(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    if (this.picker && this.pickerKey(e)) return;
    if (this.completion && this.completionKey(e)) return;
    if (this.owner.keyDown?.(e)) return;

    const history = historyKey(e);
    if (history) {
      e.preventDefault();
      this.closePopups();
      if (history === "undo") this.owner.undo();
      else this.owner.redo();
      return;
    }
    const key = shortcutKey(e);
    const element = elementKey(e);
    const changes = (e.key === "Enter" || e.key === "Tab") && !mod && !e.altKey;
    if (mod && !e.altKey && !e.shiftKey && (key === "b" || key === "i" || key === "u")) {
      e.preventDefault();
      this.toggleMark(key === "b" ? BOLD : key === "i" ? ITALIC : UNDERLINE);
    } else if (mod && !e.altKey && !e.shiftKey && key === "a") {
      e.preventDefault();
      this.selectAll();
    } else if (this.locked && (changes || element !== null)) {
      e.preventDefault();
      this.owner.refused?.();
    } else if (e.key === "Enter" && !mod && !e.altKey) {
      e.preventDefault();
      this.enter(e.shiftKey);
    } else if (e.key === "Tab" && !mod && !e.altKey) {
      e.preventDefault();
      this.cycle(e.shiftKey);
    } else if (element !== null) {
      e.preventDefault();
      this.setElement(ELEMENTS[element]);
    }
  };

  /**
   * The keyboard's on something else (a dialog, say), so this isn't for the
   * script, and goes no further: Safari types where the caret was last, and
   * Firefox cuts and pastes there, whatever has the keyboard.
   */
  private elsewhere(e: Event): boolean {
    if (document.activeElement === this.root) return false;
    e.preventDefault();
    return true;
  }

  private onBeforeInput = (e: InputEvent) => {
    const t = e.inputType;
    // An input method's: they can't be stopped, and mustn't be. (Safari puts in what's been composed with one of its own, insertFromComposition.)
    if (t.endsWith("Composition") || t.endsWith("CompositionText")) return;
    if (this.elsewhere(e)) return;
    const sel = this.selection();
    this.before = sel;
    if (t === "formatBold" || t === "formatItalic" || t === "formatUnderline") {
      e.preventDefault();
      return this.toggleMark(t === "formatBold" ? BOLD : t === "formatItalic" ? ITALIC : UNDERLINE);
    }
    if (t.startsWith("format")) return e.preventDefault();
    if (t === "historyUndo" || t === "historyRedo") {
      e.preventDefault();
      return t === "historyUndo" ? this.owner.undo() : this.owner.redo();
    }
    if (this.locked) {
      e.preventDefault();
      return this.owner.refused?.();
    }
    if (!sel) return e.preventDefault();
    // Gone from where it was for: keys can come faster than the browser says the caret's moved, and bring it back there.
    if (this.pendingAt(sel) === null) this.pending = null;
    const [start, end] = ordered(sel);
    const inOneLine = start.line === end.line && this.selectionInLines();

    if (t === "insertText" || t === "insertReplacementText") {
      const text = e.data ?? e.dataTransfer?.getData("text/plain") ?? "";
      // A letter for the picker that came without a key press (from an on-screen keyboard, say).
      const picked = this.picker && ELEMENTS.find((type) => ELEMENT[type].key === text.toUpperCase());
      if (picked) {
        e.preventDefault();
        return this.pick(picked);
      }
      picker.value = null;
      if (t === "insertText" && this.special(text, sel)) return e.preventDefault();
      // A spelling correction replaces the word it's for, which needn't be what's selected.
      const range = t === "insertReplacementText" ? e.getTargetRanges()[0] : undefined;
      const a = range && this.posOf(range.startContainer, range.startOffset);
      const b = range && this.posOf(range.endContainer, range.endOffset);
      const [from, to] = a && b ? (comparePos(a, b) <= 0 ? [a, b] : [b, a]) : [start, end];
      const oneLine = a && b ? from.line === to.line : inOneLine;
      const line = this.lines[from.line];
      const mark = this.typedMark(from, to);
      // A line with nothing marked, typed in plainly: the browser types it.
      if (oneLine && !/[\r\n\t]/.test(text) && mark === 0 && !line.style) return;
      e.preventDefault();
      const pieces = textToLines(text, line.type);
      const r = pieces.length > 1 ? replace(this.lines, from, to, pieces) : replace(this.lines, from, to, text.replace(/[\r\n\t]+/g, " "), mark);
      this.apply(asHeading(r.lines, from.line, line), r.caret, `type:${from.line}`);
      return this.offerCompletion(caretAt(r.caret.line, r.caret.offset));
    }
    if (t === "insertParagraph" || t === "insertLineBreak") {
      e.preventDefault();
      return this.enter(t === "insertLineBreak");
    }
    if (t.startsWith("delete")) return this.delete(e, sel, start, end, inOneLine);
    // Pasting and cutting are done in their own events; dragging text around isn't done at all.
    e.preventDefault();
  };

  private delete(e: InputEvent, sel: Sel, start: Pos, end: Pos, inOneLine: boolean) {
    const backward = e.inputType.includes("Backward");
    const line = this.lines[start.line];
    if (isCollapsed(sel)) {
      // Backspace in an empty parenthetical's brackets: back to dialogue.
      if (backward && line.type === "parenthetical" && /^\(\s*\)$/.test(line.text)) {
        e.preventDefault();
        const lines = this.lines.map((x, i) => (i === start.line ? { type: "dialogue" as const, text: "" } : x));
        return this.apply(lines, { line: start.line, offset: 0 });
      }
      // At a line's start or end: join it to the line before or after.
      if (backward && start.offset === 0) {
        e.preventDefault();
        const j = joinWithPrevious(this.lines, start.line);
        return j && this.apply(j.lines, j.caret);
      }
      if (!backward && start.offset >= line.text.length) {
        e.preventDefault();
        const j = joinWithNext(this.lines, start.line);
        return j && this.apply(j.lines, j.caret);
      }
      // Deleting a word or more: only as far as the line goes.
      const range = e.getTargetRanges()[0];
      const a = range && this.posOf(range.startContainer, range.startOffset);
      const b = range && this.posOf(range.endContainer, range.endOffset);
      // Nothing of the text in the way, only where it goes over to a new page: the character past that goes.
      if (a && b && comparePos(a, b) === 0) {
        e.preventDefault();
        const other = { line: start.line, offset: step(line.text, start.offset, backward) };
        const r = backward ? replace(this.lines, other, start, "") : replace(this.lines, start, other, "");
        return this.apply(r.lines, r.caret, `del:${start.line}`);
      }
      if (!a || !b || (a.line === start.line && b.line === start.line && this.selectionInLines())) return; // the browser's own
      e.preventDefault();
      const [from, to] = comparePos(a, b) <= 0 ? [a, b] : [b, a];
      const clipped = backward ? { line: start.line, offset: from.line < start.line ? 0 : from.offset } : start;
      const clippedEnd = backward ? start : { line: start.line, offset: to.line > start.line ? line.text.length : to.offset };
      const r = replace(this.lines, clipped, clippedEnd, "");
      return this.apply(r.lines, r.caret, `del:${start.line}`);
    }
    if (inOneLine) return; // the browser's own
    e.preventDefault();
    const r = replace(this.lines, start, end, "");
    this.apply(r.lines, r.caret);
  }

  /** An input method is composing, or has done: the stylesheet's told too (see "An empty line" in script.css). */
  private setComposing(on: boolean) {
    this.composing = on;
    this.root.classList.toggle("composing", on);
  }

  /**
   * An input method starts composing. What's selected goes first, leaving
   * things as a letter typed over it would: a browser composing in its place
   * can lose the marks round it or, over lines, leave each step in the text.
   */
  private onComposing = () => {
    this.setComposing(true);
    this.closePopups();
    this.composed = null;
    const sel = (this.before = this.selection());
    if (!sel || this.locked) return;
    const [start, end] = ordered(sel);
    const over = !isCollapsed(sel);
    if (over || this.pendingAt(sel) !== null) this.composed = { at: start, mark: this.typedMark(start, end), over };
    if (!over) return;
    const typed = replace(this.lines, start, end, "x");
    this.render(replace(typed.lines, start, typed.caret, "").lines);
    this.select(caretAt(start.line, start.offset), false);
  };

  /** After the browser typed or deleted inside a line: read the line back. */
  private onInput = (e: Event) => {
    if (e instanceof InputEvent && e.isComposing) return; // read when the input method's done
    const { before, composed } = this;
    this.before = this.composed = null;
    if (this.locked) {
      // Changed while it can't be (only an input method could): back as it was, the caret too.
      this.rebuild();
      if (before) this.select(before, false);
      return;
    }
    if (!this.intact()) {
      // The browser changed lines it shouldn't have: read them all back.
      return this.readAll(before);
    }
    const sel = this.selection();
    const at = sel?.focus.line ?? -1;
    let lines = this.lines;
    const changed: number[] = [];
    const check = (i: number) => {
      const text = textOf(this.els[i]);
      let marks = marksOn(this.els[i]);
      if (composed?.at.line === i) {
        const from = composed.at.offset;
        const to = from + Math.max(0, text.length - lines[i].text.length);
        marks = marks.slice(0, from) + String(composed.mark).repeat(to - from) + marks.slice(to);
      }
      if (text === lines[i].text && marks === marksOf(lines[i])) return;
      if (lines === this.lines) lines = lines.slice();
      (lines as ScriptLine[])[i] = lineOf(lines[i].type, text, marks);
      changed.push(i);
    };
    if (at >= 0) check(at);
    if (changed.length === 0) for (let i = 0; i < lines.length; i++) check(i);
    // Composing given up: what was selected has gone all the same.
    if (changed.length === 0 && !composed?.over) return;

    const i = changed[0] ?? composed!.at.line;
    lines = asHeading(lines, i, this.lines[i]);
    const redrawn = changed.some((n) => stray(this.els[n]) || marksOn(this.els[n]) !== marksOf(lines[n]));
    for (const n of changed) this.fill(this.els[n], lines[n]);
    this.lines = lines;
    this.decorate();
    const typing = e instanceof InputEvent && e.inputType.startsWith("delete") ? "del" : "type";
    this.owner.edit(lines, before, sel, `${typing}:${i}`);
    // Drawn again, the caret's put back where it was.
    if (redrawn && sel) this.select(sel, false);
    if (sel) this.offerCompletion(sel);
  };

  /** Read every line back from the page, keeping each one's element. `before`: the selection before what changed it. */
  private readAll(before: Sel | null) {
    const kids = Array.from(this.root.children).filter((k): k is HTMLElement => k instanceof HTMLElement);
    const lines: ScriptLine[] = kids.map((k, i) => {
      const type = ELEMENTS.includes(k.dataset.type as ElementType) ? (k.dataset.type as ElementType) : (this.lines[i]?.type ?? "action");
      return lineOf(type, textOf(k), marksOn(k));
    });
    if (lines.length === 0) lines.push({ type: this.lines[0]?.type ?? "scene", text: (this.root.textContent ?? "").replace(/\s+/g, " ") });
    const caret = this.selection()?.focus ?? { line: 0, offset: 0 };
    const sel = clampSel(lines, caretAt(caret.line, caret.offset));
    this.lines = lines;
    this.rebuild();
    this.owner.edit(lines, before, sel);
    this.select(sel);
  }

  private onSelectionChange = () => {
    const sel = this.selection();
    if (!sel) return;
    this.lastSel = sel;
    if (this.pending && (!isCollapsed(sel) || comparePos(sel.focus, this.pending.at) !== 0)) this.pending = null;
    this.markCurrent(sel.focus.line);
    this.owner.selected(sel);
    const p = this.picker;
    if (p && (p.line !== sel.focus.line || !isCollapsed(sel))) picker.value = null;
    const c = this.completion;
    if (c && (c.line !== sel.focus.line || !isCollapsed(sel) || sel.focus.offset !== this.lines[c.line]?.text.length)) completion.value = null;
  };

  private copy(e: ClipboardEvent): [Pos, Pos] | null {
    const sel = this.selection();
    if (!sel || isCollapsed(sel) || !e.clipboardData) return null;
    e.preventDefault();
    const [start, end] = ordered(sel);
    writeClip(e.clipboardData, slice(this.lines, start, end));
    return [start, end];
  }

  private onCopy = (e: ClipboardEvent) => void this.copy(e);

  private onCut = (e: ClipboardEvent) => {
    if (this.elsewhere(e)) return;
    if (this.locked) {
      e.preventDefault();
      return this.owner.refused?.();
    }
    const range = this.copy(e);
    if (!range) return;
    const r = replace(this.lines, range[0], range[1], "");
    this.apply(r.lines, r.caret);
  };

  private onPaste = (e: ClipboardEvent) => {
    if (this.elsewhere(e)) return;
    e.preventDefault();
    if (this.locked) return this.owner.refused?.();
    const sel = this.selection();
    if (!sel || !e.clipboardData) return;
    const [start, end] = ordered(sel);
    // Lines copied from a script here keep their elements; anything else is pasted as text.
    let pieces: string | ScriptLine[] | null = readClip(e.clipboardData);
    if (!pieces) {
      const text = newlines(e.clipboardData.getData("text/plain"));
      const lines = textToLines(text, this.lines[start.line].type);
      // One line of text goes in as text, as it is, into whatever line it's pasted in.
      pieces = !/[\n\f]/.test(text) ? plainText(text) : lines.length === 1 ? lines[0].text : lines;
    }
    if (pieces.length === 0) return;
    const r = replace(this.lines, start, end, pieces);
    this.apply(r.lines, r.caret);
  };

  // ---------- The element picker ----------

  private openPicker(line: number) {
    completion.value = null;
    const at = this.placeOf({ line, offset: 0 });
    picker.value = { line, active: ELEMENTS.indexOf(this.lines[line].type), editor: this, ...at };
  }

  /** Choose an element in the picker for its line. */
  pick(type: ElementType) {
    const p = this.picker;
    picker.value = null;
    if (!p) return;
    this.select(caretAt(p.line, 0), false);
    this.setElement(type);
  }

  private pickerKey(e: KeyboardEvent): boolean {
    const p = this.picker!;
    if (MODIFIERS.has(e.key)) return false; // on the way to a capital, say
    if (e.ctrlKey || e.metaKey || e.altKey) {
      picker.value = null;
      return false;
    }
    const byKey = ELEMENTS.find((t) => ELEMENT[t].key === e.key.toUpperCase());
    if (byKey && e.key.length === 1) {
      e.preventDefault();
      this.pick(byKey);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      picker.value = { ...p, active: (p.active + step + ELEMENTS.length) % ELEMENTS.length };
    } else if (e.key === "Enter") {
      e.preventDefault();
      this.pick(ELEMENTS[p.active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      picker.value = null;
    } else {
      // Any other key closes it and does what it does.
      picker.value = null;
      return false;
    }
    return true;
  }

  // ---------- Completions ----------

  /** Offer ways to finish the line, if there are any, after typing in it. */
  private offerCompletion(sel: Sel) {
    const { line, offset } = sel.focus;
    const d = this.dismissed;
    if (d && (d.line !== line || d.text !== this.lines[line]?.text)) this.dismissed = null;
    const c = this.completions && isCollapsed(sel) && !this.dismissed ? completionFor(this.lines, line, offset) : null;
    completion.value = c ? { ...c, line, active: 0, editor: this, ...this.placeOf({ line, offset: c.from }) } : null;
  }

  /** Finish the line with a completion; with Enter, a name or time of day also ends the line. */
  accept(index: number, enter: boolean) {
    const c = this.completion;
    completion.value = null;
    if (!c || !this.lines[c.line]) return;
    const end = { line: c.line, offset: this.lines[c.line].text.length };
    const r = replace(this.lines, { line: c.line, offset: c.from }, end, c.items[index]);
    if (enter && c.ends) {
      const s = splitLine(r.lines, r.caret);
      return this.apply(s.lines, s.caret);
    }
    this.apply(r.lines, r.caret);
    this.offerCompletion(caretAt(r.caret.line, r.caret.offset));
    // What comes next, that is: not what's just been taken, and longer ones it starts.
    if (this.completion?.from === c.from) completion.value = null;
  }

  private completionKey(e: KeyboardEvent): boolean {
    const c = this.completion!;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      completion.value = { ...c, active: (c.active + step + c.items.length) % c.items.length };
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      this.accept(c.active, true);
    } else if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      this.accept(c.active, false);
    } else if (e.key === "Escape") {
      e.preventDefault();
      completion.value = null;
      this.dismissed = { line: c.line, text: this.lines[c.line]?.text ?? "" };
    } else {
      return false;
    }
    return true;
  }

  closePopups = () => {
    if (this.picker) picker.value = null;
    if (this.completion) completion.value = null;
  };

  /** Keep the popups beside their line as the page scrolls. */
  reposition() {
    const p = this.picker;
    if (p && this.els[p.line]) picker.value = { ...p, ...this.placeOf({ line: p.line, offset: 0 }) };
    const c = this.completion;
    if (c && this.els[c.line]) completion.value = { ...c, ...this.placeOf({ line: c.line, offset: c.from }) };
  }
}
