// The Script tab's margin, right of the page: notes and comments, each card
// level with what it's on (the notes first: the comments go where they
// leave room). What they're on is marked on the text, and a note has a
// dotted line from it to its card. This is what they share: starting a
// comment or a note, picking out the one the caret's in, the marks, and
// laying the cards out. See SCOPE.md, "Notes" and "Comments".

import { batch } from "@preact/signals";
import { LOCKED, activeComment, activeNote, board, composer, currentDraft, isLocked, scriptSel, setShown, showComments, showNotes, showResolved, type Composer } from "../store";
import { isOnNothing, rangeAt } from "../anchors";
import { isOpen } from "../drafts";
import { caretAt, clampSel, comparePos, isCollapsed, type Pos, type Sel } from "../script";
import { scriptEditor } from "../scriptHandle";
import { notice } from "../files";
import type { ScriptEditor } from "../scriptEditor";

/** The card of a comment or note still being written, among the others. */
export const NEW = "new";

/** The space between cards in a margin, in pixels. */
export const GAP = 8;

// ---------- What's shown ----------

/** Whether each margin is showing: it's on, and has a card to show (or one being written). */
export function marginsShowing(): { notes: boolean; comments: boolean } {
  const d = currentDraft(board.value);
  const c = composer.value;
  const resolved = showResolved.value;
  return {
    notes: showNotes.value && (c?.kind === "note" || d.notes.length > 0),
    comments: showComments.value && (c?.kind === "comment" || d.comments.some((k) => resolved || isOpen(k))),
  };
}

// ---------- Starting one ----------

/** Back to the script, the caret (or selection) somewhere in it. */
export function backToScript(sel: Sel) {
  const ed = scriptEditor;
  if (ed) ed.select(clampSel(ed.lines, sel), false);
}

/** The selection in the script as it is this moment (the browser says it's changed a moment later). */
function selectionNow(): Sel {
  const d = currentDraft();
  return clampSel(d.script, scriptEditor?.selection() ?? scriptSel.peek() ?? caretAt(0, 0));
}

/** How many comments and notes have been started: each one's number. */
let started = 0;

function compose(c: Omit<Composer, "id">) {
  batch(() => {
    if (c.kind === "comment" && !showComments.peek()) setShown({ comments: true });
    if (c.kind === "note" && !showNotes.peek()) setShown({ notes: true });
    activeComment.value = null;
    // A comment on a note: the note stays picked out while it's written.
    activeNote.value = c.kind === "comment" ? c.note : null;
    composer.value = { ...c, id: ++started };
  });
}

/**
 * Start writing a comment on what's selected in the script (or, with
 * nothing selected, on the line the caret's in); or a note on it (with
 * nothing selected, on the whole element the caret's in).
 */
export function startComposing(kind: Composer["kind"]) {
  // A locked draft can be commented on, but takes no more notes.
  if (kind === "note" && isLocked()) {
    notice.value = LOCKED;
    return;
  }
  const d = currentDraft();
  const sel = selectionNow();
  const { from, to } = rangeAt(d.script, sel);
  if (comparePos(from, to) >= 0) {
    notice.value = kind === "comment" ? "Select some of the script to comment on it." : "A note goes on some of the script: select some, or put the caret in a line with something in it.";
    return;
  }
  compose({ kind, from, to, element: kind === "note" && isCollapsed(sel), note: null });
}

/** Start writing a comment on a note. */
export function startCommentOn(note: string) {
  const n = currentDraft().notes.find((x) => x.id === note);
  if (n) compose({ kind: "comment", from: n.from, to: n.from, element: false, note });
}

/** The caret's moved in the script: the comment and the note it's in are picked out (or none, if it's in none). */
export function pickAt(p: Pos) {
  if (composer.peek()) return;
  const d = currentDraft();
  const inside = (a: { from: Pos; to: Pos }) => comparePos(a.from, p) <= 0 && comparePos(p, a.to) <= 0;
  let comment: string | null = null;
  if (showComments.peek()) {
    const resolved = showResolved.peek();
    let found: { from: Pos; id: string } | null = null;
    for (const c of d.comments) {
      if (c.note !== null || !(resolved || isOpen(c)) || isOnNothing(c) || !inside(c)) continue;
      // Inside more than one: the one that starts last, as it's the one most likely meant.
      if (!found || comparePos(c.from, found.from) >= 0) found = c;
    }
    comment = found?.id ?? null;
  }
  let note: string | null = null;
  if (showNotes.peek()) {
    let found: { from: Pos; id: string } | null = null;
    for (const n of d.notes) {
      if (isOnNothing(n) || !inside(n)) continue;
      if (!found || comparePos(n.from, found.from) >= 0) found = n;
    }
    note = found?.id ?? null;
  }
  batch(() => {
    if (activeComment.peek() !== comment) activeComment.value = comment;
    if (activeNote.peek() !== note) activeNote.value = note;
  });
}

// ---------- Marks on the text ----------

const highlights = typeof CSS !== "undefined" && "highlights" in CSS ? CSS.highlights : null;
const MARKS = ["scenery-comment", "scenery-resolved", "scenery-comment-active", "scenery-note", "scenery-note-active"] as const;

function mark(name: (typeof MARKS)[number], ranges: Range[]) {
  if (!highlights) return;
  if (ranges.length) highlights.set(name, new Highlight(...ranges));
  else highlights.delete(name);
}

/** No marks on the text (the Script tab's gone). */
export function clearMarks() {
  for (const name of MARKS) highlights?.delete(name);
}

/**
 * Mark what comments and notes are on: open comments, resolved ones (while
 * they're shown), the one picked out more strongly; notes on some text (one
 * on a whole element has its line to it instead), the one picked out more
 * strongly. Marks are kept by the browser, apart from the text, so marking
 * it never gets in the way of typing in it.
 */
function markText(ed: ScriptEditor) {
  const d = currentDraft(board.peek());
  const pending = composer.peek();
  const active = activeComment.peek();
  const picked = activeNote.peek();
  const open: Range[] = [];
  const resolved: Range[] = [];
  const strong: Range[] = [];
  const notes: Range[] = [];
  const noteStrong: Range[] = [];
  if (showComments.peek()) {
    const all = showResolved.peek();
    for (const c of d.comments) {
      if (c.note !== null || isOnNothing(c) || !(isOpen(c) || all || c.id === active)) continue;
      const r = ed.rangeOf(c.from, c.to);
      if (r) (c.id === active ? strong : isOpen(c) ? open : resolved).push(r);
    }
  }
  if (showNotes.peek()) {
    for (const n of d.notes) {
      if (isOnNothing(n) || (n.element && n.id !== picked)) continue;
      const r = ed.rangeOf(n.from, n.to);
      if (r) (n.id === picked ? noteStrong : notes).push(r);
    }
  }
  if (pending && pending.note === null) {
    const r = ed.rangeOf(pending.from, pending.to);
    if (r) (pending.kind === "note" ? noteStrong : strong).push(r);
  }
  mark("scenery-comment", open);
  mark("scenery-resolved", resolved);
  mark("scenery-comment-active", strong);
  mark("scenery-note", notes);
  mark("scenery-note-active", noteStrong);
}

// ---------- Laying the cards out ----------

/** The margin's own: put its cards beside what they're on (notes first: a comment on a note goes under it). */
const layouts: { cards: ((ed: ScriptEditor) => void) | null; after: ((ed: ScriptEditor) => void)[] } = {
  cards: null,
  after: [],
};

export function setLayout(fn: ((ed: ScriptEditor) => void) | null) {
  layouts.cards = fn;
}

/** Something else to put in place once the cards are (the lines to the notes, the buttons beside a selection). */
export function afterLayout(fn: (ed: ScriptEditor) => void): () => void {
  layouts.after.push(fn);
  return () => {
    layouts.after = layouts.after.filter((f) => f !== fn);
  };
}

/** Mark the text and put each card beside it: after the script's drawn, or laid out anew. */
export function refreshMargins() {
  const ed = scriptEditor;
  if (!ed) return;
  markText(ed);
  layouts.cards?.(ed);
  for (const fn of layouts.after) fn(ed);
}

/** A card in a margin, and how far down the window it wants to be (null: nowhere in particular). */
export interface Placed {
  card: HTMLElement;
  id: string;
  y: number | null;
}

/** Where a card is in the margin: from its top to its bottom, in pixels from the margin's top. */
export interface Span {
  top: number;
  bottom: number;
}

/**
 * Each card level with what it's on, as near as it can be without covering
 * another, or any of the cards already in place (`taken`). The one picked
 * out (or being written) is as level with it as those let it be; the cards
 * before it go up out of its way, those after it down. Where each went.
 */
export function layOutCards(el: HTMLElement, placed: Placed[], focus: string | null, taken: readonly Span[] = []): (Span & { id: string })[] {
  const origin = el.getBoundingClientRect().top;
  const items = placed.map((p) => ({ ...p, want: p.y === null ? 0 : Math.max(0, Math.round(p.y - origin)), height: p.card.offsetHeight }));
  items.sort((a, b) => a.want - b.want); // stable: cards on one line stay in the order of their text
  const tops = items.map((i) => i.want);
  const hit = (y: number, h: number) => taken.find((t) => y < t.bottom + GAP && y + h + GAP > t.top);
  /** The first place at or below `y` with room for it. */
  const below = (y: number, h: number) => {
    for (let t = hit(y, h); t; t = hit(y, h)) y = t.bottom + GAP;
    return y;
  };
  /** The first place at or above `y` with room for it. */
  const above = (y: number, h: number) => {
    for (let t = hit(y, h); t; t = hit(y, h)) y = t.top - GAP - h;
    return y;
  };
  const down = (from: number, y: number) => {
    for (let k = from; k < items.length; k++) {
      tops[k] = below(Math.max(items[k].want, y), items[k].height);
      y = tops[k] + items[k].height + GAP;
    }
  };
  const at = focus === null ? -1 : items.findIndex((i) => i.id === focus);
  if (at < 0) down(0, 0);
  else {
    down(at, items[at].want);
    let limit = tops[at] - GAP;
    for (let k = at - 1; k >= 0; k--) {
      tops[k] = above(Math.min(items[k].want, limit - items[k].height), items[k].height);
      limit = tops[k] - GAP;
    }
    if (items.length && tops[0] < 0) down(0, 0); // no room above it: as if none were picked out
  }
  return items.map((item, k) => {
    item.card.style.top = `${tops[k]}px`;
    return { id: item.id, top: tops[k], bottom: tops[k] + item.height };
  });
}
