// The margin right of the Script tab's page: the notes' cards and the
// comments', each level with what it's on. The notes are put in place
// first, and with them the comment picked out (or being written), so it's
// always beside its text; the other comments then go where they leave room
// (a comment on a note just under it). See SCOPE.md, "Notes" and "Comments".

import { useLayoutEffect, useRef } from "preact/hooks";
import { activeComment, activeNote, board, composer, currentDraft, showResolved } from "../store";
import { comparePos } from "../script";
import { placeOf } from "../drafts";
import { commentCards } from "./Comments";
import { noteCards } from "./Notes";
import { GAP, NEW, keepWritingInSight, layOutCards, marginsShowing, refreshMargins, setLayout } from "./margins";

/** The margin's cards of one kind, each with what it is: a note, a comment, or the one being written. */
const cardsOf = (el: HTMLElement, kind: "note" | "comment") => Array.from(el.querySelectorAll<HTMLElement>(`:scope > .${kind}-card`), (card) => ({ card, id: card.dataset.id ?? "" }));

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
      const writing = (kind: "note" | "comment") => (now?.kind === kind ? now : undefined);
      const notes = cardsOf(el, "note").map((x) => {
        const n = x.id === NEW ? writing("note") : draft.notes.find((n) => n.id === x.id);
        return { ...x, y: n ? ed.topOf(n.from) : null };
      });
      const comments = cardsOf(el, "comment").map((x) => {
        const c = x.id === NEW ? writing("comment") : draft.comments.find((c) => c.id === x.id);
        const under = notes.some((n) => n.id === c?.note) ? c!.note : null;
        return { ...x, under, y: c ? ed.topOf(placeOf(draft, c)) : null };
      });
      const picked = now ? NEW : activeComment.peek();
      const beside = comments.find((c) => c.id === picked && c.under === null);
      const first = layOutCards(el, beside ? [...notes, beside] : notes, writing("note") ? NEW : (activeNote.peek() ?? beside?.id ?? null));
      const placed = new Map(first.map((s) => [s.id, s]));
      const origin = el.getBoundingClientRect().top;
      const rest = layOutCards(
        el,
        comments.map((c) => {
          if (c === beside) return { ...c, y: origin + placed.get(c.id)!.top };
          // On a note: just under its card; or, with the notes hidden, level with where the note is (what it was on when it was written may have moved).
          return c.under === null ? c : { ...c, y: origin + placed.get(c.under)!.bottom + GAP };
        }),
        picked,
        first.filter((s) => s.id !== beside?.id),
      );
      el.style.minHeight = `${Math.max(0, ...first.map((s) => s.bottom), ...rest.map((s) => s.bottom))}px`;
    });
    // A card growing or shrinking (a reply being typed, a picture drawn) moves the ones below it.
    watch.current = new ResizeObserver(() => {
      refreshMargins();
      keepWritingInSight();
    });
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

  /** The pointer's come to a card, or gone from one: what it's on is marked so (see pointedCard). */
  const pointed = (e: PointerEvent) => {
    if ((e.target as HTMLElement).parentElement === ref.current) refreshMargins();
  };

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
      onPointerEnterCapture={pointed}
      onPointerLeaveCapture={pointed}
    >
      {cards.map((x) => x.card)}
    </aside>
  );
}
