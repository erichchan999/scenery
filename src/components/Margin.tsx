// The margin right of the Script tab's page: the notes' cards and the
// comments', each level with what it's on. The notes are put in place
// first; the comments then go where they leave room (a comment on a note
// just under it). See SCOPE.md, "Notes" and "Comments".

import { useLayoutEffect, useRef } from "preact/hooks";
import { activeComment, activeNote, board, composer, currentDraft, showResolved } from "../store";
import { comparePos } from "../script";
import { commentCards } from "./Comments";
import { noteCards } from "./Notes";
import { GAP, NEW, layOutCards, marginsShowing, refreshMargins, setLayout } from "./margins";

export function SideMargin() {
  const d = currentDraft(board.value);
  const showing = marginsShowing();
  const pending = composer.value;
  const ref = useRef<HTMLElement>(null);
  const watch = useRef<ResizeObserver | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    setLayout((ed) => {
      const draft = currentDraft(board.peek());
      const now = composer.peek();
      const notesById = new Map(draft.notes.map((n) => [n.id, n]));
      const commentsById = new Map(draft.comments.map((c) => [c.id, c]));
      const notes = layOutCards(
        el,
        Array.from(el.querySelectorAll<HTMLElement>(":scope > .note-card"), (card) => {
          const id = card.dataset.id ?? "";
          const n = id === NEW ? (now?.kind === "note" ? now : null) : notesById.get(id);
          return { card, id, y: n ? ed.topOf(n.from) : null };
        }),
        now?.kind === "note" ? NEW : activeNote.peek(),
      );
      const origin = el.getBoundingClientRect().top;
      const noteAt = new Map(notes.map((s) => [s.id, s]));
      const comments = layOutCards(
        el,
        Array.from(el.querySelectorAll<HTMLElement>(":scope > .comment-card"), (card) => {
          const id = card.dataset.id ?? "";
          const c = id === NEW ? (now?.kind === "comment" ? now : null) : commentsById.get(id);
          if (!c) return { card, id, y: null };
          // On a note: just under its card; or, with the notes hidden, level with where the note is (what it was on when it was written may have moved).
          const under = c.note !== null ? noteAt.get(c.note) : undefined;
          const at = c.note !== null ? (notesById.get(c.note)?.from ?? c.from) : c.from;
          return { card, id, y: under ? origin + under.bottom + GAP : ed.topOf(at) };
        }),
        now?.kind === "comment" ? NEW : activeComment.peek(),
        notes,
      );
      el.style.minHeight = `${Math.max(0, ...notes.map((s) => s.bottom), ...comments.map((s) => s.bottom))}px`;
    });
    // A card growing or shrinking (a reply being typed, a picture drawn) moves the ones below it.
    watch.current = new ResizeObserver(() => refreshMargins());
    return () => {
      watch.current?.disconnect();
      setLayout(null);
    };
  }, []);

  // After every change: anything could have moved.
  useLayoutEffect(() => {
    const ro = watch.current!;
    ro.disconnect();
    for (const card of ref.current!.children) ro.observe(card);
    refreshMargins();
  });

  // In the order of what they're on, a note before the comments on the same place.
  const cards = [
    ...(showing.notes ? noteCards(d, activeNote.value, pending).map((x) => ({ ...x, note: 0 })) : []),
    ...(showing.comments ? commentCards(d, showResolved.value, activeComment.value, pending).map((x) => ({ ...x, note: 1 })) : []),
  ].sort((a, b) => comparePos(a.at, b.at) || a.note - b.note);

  return (
    <aside
      ref={ref}
      class="side-margin"
      aria-label="Notes and comments"
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        activeNote.value = null;
        activeComment.value = null;
      }}
    >
      {cards.map((x) => x.card)}
    </aside>
  );
}
