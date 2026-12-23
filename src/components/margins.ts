// The Script tab's margin, right of the page: notes and comments, each card
// level with what it's on (the one picked out before all others; then the
// notes; then the comments, where those leave room). What they're on is
// marked on the text, and a note has a dotted line from it to its card.
// This is what they share: starting a comment or a note, picking out the
// one the caret's in, the marks, and laying the cards out. See SCOPE.md,
// "Notes" and "Comments".

import { batch } from "@preact/signals";
import { LOCKED, activeComment, activeNote, board, composer, currentDraft, isHalfWritten, isLocked, setShown, showComments, showNotes, showResolved, type Composer } from "../store";
import { isOnNothing, rangeAt } from "../anchors";
import { isOpen } from "../drafts";
import { clampSel, comparePos, isCollapsed, type Pos, type Sel } from "../script";
import { gliding, highlight } from "../dom";
import { backToScript, lastSel, scriptEditor } from "../scriptHandle";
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

/** The selection in the script as it is this moment (the browser says it's changed a moment later). */
function selectionNow(): Sel {
  const d = currentDraft();
  return clampSel(d.script, scriptEditor?.selection() ?? lastSel());
}

/** How many comments and notes have been started: each one's number. */
let started = 0;

/** With one half written, another isn't started, which would lose it: the keyboard goes back to it. True if there was one. */
function goOnWriting(): boolean {
  const c = composer.peek();
  if (!c || !isHalfWritten(c)) return false;
  const card = document.querySelector<HTMLElement>(`.side-margin > [data-id="${NEW}"]`);
  if (card) bringInSight(card);
  [...(card?.querySelectorAll("textarea") ?? [])].at(-1)?.focus({ preventScroll: true });
  notice.value = `Post the ${c.kind} you're writing first, or cancel it.`;
  return true;
}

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
  if (goOnWriting()) return;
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
  if (n && !goOnWriting()) compose({ kind: "comment", from: n.from, to: n.from, element: false, note });
}

/**
 * A new one's posted, or not going to be: the keyboard goes from its card
 * back to the script, with `sel` selected (or to the ⋯ of the note it's on).
 * Not if it's gone on somewhere else since.
 */
export function backFrom(pending: Composer, sel: Sel) {
  const card = (id: string) => `.side-margin > [data-id="${id}"]`;
  const el = document.activeElement;
  if (el && el !== document.body && !el.closest(card(NEW))) return;
  if (pending.note === null) backToScript(sel);
  else document.querySelector<HTMLElement>(`${card(pending.note)} .more > button`)?.focus({ preventScroll: true });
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

/**
 * What's on the text, and the marks each can have: as it is, picked out, and
 * with the pointer on its card. From the bottom up, where one's over another:
 * those last two are solid, so marks never pile up over the same words till
 * they're hard to read.
 */
const KINDS = ["note", "resolved", "comment"] as const;
type Kind = (typeof KINDS)[number];
type Mark = Kind | `${Kind}-active` | `${Kind}-pointed`;
const MARKS: Mark[] = [...KINDS, ...KINDS.map((k) => `${k}-active` as const), ...KINDS.map((k) => `${k}-pointed` as const)];

/** No marks on the text (the Script tab's gone). */
export function clearMarks() {
  for (const m of MARKS) highlight(`scenery-${m}`);
}

/** The card the pointer's on: what it's on shows up more, as does a note's line, so it's plain which is whose. */
export const pointedCard = () => document.querySelector<HTMLElement>(".side-margin > :hover")?.dataset.id ?? null;

/**
 * Mark what comments and notes are on: open comments, resolved ones (while
 * they're shown), and notes on some text (one on a whole element has its
 * line to it instead); the one picked out more strongly. Marks are kept by
 * the browser, apart from the text, so marking it never gets in the way of
 * typing in it.
 */
function markText(ed: ScriptEditor) {
  const d = currentDraft(board.peek());
  const pending = composer.peek();
  const pointed = pointedCard();
  const ranges = new Map<Mark, Range[]>(MARKS.map((m) => [m, []]));
  const mark = (m: Mark, on: { from: Pos; to: Pos }) => {
    const r = ed.rangeOf(on.from, on.to);
    if (r) ranges.get(m)!.push(r);
  };
  if (showComments.peek()) {
    const active = activeComment.peek();
    const all = showResolved.peek();
    for (const c of d.comments) {
      if (c.note !== null || isOnNothing(c) || !(isOpen(c) || all)) continue;
      const kind = isOpen(c) ? "comment" : "resolved";
      mark(c.id === active ? `${kind}-active` : kind, c);
      if (c.id === pointed && c.id !== active) mark(`${kind}-pointed`, c);
    }
  }
  if (showNotes.peek()) {
    const active = activeNote.peek();
    for (const n of d.notes) {
      if (isOnNothing(n)) continue;
      if (n.id === active) mark("note-active", n);
      else if (!n.element) mark("note", n);
      if (n.id === pointed && n.id !== active) mark("note-pointed", n);
    }
  }
  if (pending && pending.note === null) mark(`${pending.kind}-active`, pending);
  // Each over those before it in the list, and all of them under the marks of what Ctrl+F finds (0).
  MARKS.forEach((m, i) => highlight(`scenery-${m}`, ranges.get(m), i - MARKS.length));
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

/** Clear of the window's edge, in pixels: what's scrolled to. */
const EDGE = 24;

/**
 * Scroll to a card, or part of one, if it isn't all in sight where it's
 * going (what it's on may be a good way up or down): its foot, but its head
 * before that.
 */
export function bringInSight(el: HTMLElement) {
  requestAnimationFrame(() => {
    const scroller = el.closest(".script-scroll");
    const card = el.closest<HTMLElement>(".side-margin > *");
    if (!scroller || !card) return;
    // Where it's going, not where it is: cards slide to their places.
    const sliding = (parseFloat(card.style.top) || 0) - card.offsetTop;
    const top = el.getBoundingClientRect().top + sliding - scroller.getBoundingClientRect().top;
    const by = Math.min(top - EDGE, Math.max(0, top + el.offsetHeight + EDGE - scroller.clientHeight));
    if (by) scroller.scrollBy({ top: by, behavior: gliding() });
  });
}

/**
 * What's being written in a card (all of it, or an answer in it) stays in
 * sight as it's started and as it grows, down to the buttons at its foot.
 * (Taller than the window, it's left to the browser, which keeps the caret
 * in sight.)
 */
export function keepWritingInSight() {
  const box = document.activeElement?.closest(".body-editor")?.closest<HTMLElement>(".comment-reply, .reply-box, .side-margin > *");
  const scroller = box?.closest(".script-scroll");
  if (box && scroller && box.offsetHeight + 2 * EDGE <= scroller.clientHeight) bringInSight(box);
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
 * before it go up out of its way, those after it down (or, with no room for
 * them all above it, the others go down round it). Where each went.
 */
export function layOutCards(el: HTMLElement, placed: Placed[], focus: string | null, taken: readonly Span[] = []): (Span & { id: string })[] {
  const origin = el.getBoundingClientRect().top;
  const items = placed.map((p) => {
    const want = p.y === null ? 0 : Math.max(0, Math.round(p.y - origin));
    return { ...p, want, top: want, height: p.card.offsetHeight };
  });
  items.sort((a, b) => a.want - b.want); // stable: cards on one line stay in the order of their text
  const inTheWay = [...taken];
  const hit = (y: number, h: number) => inTheWay.find((t) => y < t.bottom + GAP && y + h + GAP > t.top);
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
  const down = (list: typeof items, y = 0) => {
    for (const i of list) {
      i.top = below(Math.max(i.want, y), i.height);
      y = i.top + i.height + GAP;
    }
  };
  const picked = items.find((i) => i.id === focus);
  if (!picked) down(items);
  else {
    const at = items.indexOf(picked);
    down(items.slice(at));
    let limit = picked.top - GAP;
    for (const i of items.slice(0, at).reverse()) {
      i.top = above(Math.min(i.want, limit - i.height), i.height);
      limit = i.top - GAP;
    }
    if (items[0].top < 0) {
      inTheWay.push({ top: picked.top, bottom: picked.top + picked.height });
      down(items.filter((i) => i !== picked));
    }
  }
  return items.map(({ id, card, top, height }) => {
    card.style.top = `${top}px`;
    return { id, top, bottom: top + height };
  });
}
