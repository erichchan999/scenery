import { useLayoutEffect, useRef } from "preact/hooks";
import { UNTITLED, type Card, type CardId, type ColorName } from "../model";
import { updateCard } from "../ops";
import { armDrag, draggingIds } from "../drag";
import { composing } from "../dom";
import {
  editChange,
  editing,
  selectOnly,
  selection,
  startEditing,
  stopEditing,
  toggleSelected,
  type EditTarget,
} from "../store";

interface Props {
  id: CardId;
  card: Card;
  variant: "timeline" | "scratch";
  /** Scene number, for cards in the timeline. */
  number?: number;
}

/** A card's colour (or a colour swatch's), for its `style`. */
export const colorStyle = (color: ColorName | null) => (color ? { "--c": `var(--${color})` } : undefined);

/**
 * Which of the hand-drawn shapes the Sketch theme gives a card (its
 * `data-look`): fixed by the card's id, so a card keeps its shape as it moves.
 * scripts/make-sketch.mjs draws this many.
 */
export const LOOKS = 6;
export function lookOf(id: CardId) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % LOOKS;
}

/**
 * Pressing and clicking a card or act break. A press selects it (Shift:
 * adds or removes it) and can start a drag. Clicking the only selected
 * item edits it; clicking one of several selected narrows the selection to it.
 */
export function useSelectable(id: string, editing: boolean, edit: (e: MouseEvent) => void) {
  const wasOnlySelection = useRef(false);
  return {
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0 || editing) return;
      const selected = selection.value.has(id);
      wasOnlySelection.current = selected && selection.value.size === 1;
      if (e.shiftKey) toggleSelected(id);
      else if (!selected) selectOnly(id);
      armDrag(e, id, e.currentTarget as HTMLElement);
    },
    onClick(e: MouseEvent) {
      if (e.shiftKey || editing) return;
      if (wasOnlySelection.current) edit(e);
      else selectOnly(id);
    },
  };
}

/**
 * One index card. Click selects it; clicking the text of a card that's
 * already selected (or double-clicking, or Enter) edits it in place.
 */
export function CardView({ id, card, variant, number }: Props) {
  const target = editing.value?.id === id ? editing.value : null;
  const selected = selection.value.has(id);
  const press = useSelectable(id, !!target, (e) => startEditing(editTargetAt(e, id)));
  const onDblClick = (e: MouseEvent) => {
    if (!e.shiftKey && !target) startEditing(editTargetAt(e, id));
  };

  const dragged = draggingIds.value.has(id);
  const cls = ["card", variant, selected && "selected", target && "editing", dragged && "dragged"].filter(Boolean).join(" ");
  return (
    <article class={cls} data-card-id={id} data-look={lookOf(id)} style={colorStyle(card.color)} {...press} onDblClick={onDblClick}>
      {target ? <CardEditor id={id} card={card} target={target} number={number} /> : <CardFace card={card} number={number} />}
    </article>
  );
}

/** What's written on a card: heading (with scene number) and summary. */
export function CardFace({ card, number }: { card: Card; number?: number }) {
  return (
    <>
      <h3 class="heading" title={card.heading}>
        {number !== undefined && <span class="num">{number}</span>}
        {card.heading ? <span class="text">{card.heading}</span> : <span class="placeholder">{UNTITLED}</span>}
      </h3>
      <p class="summary">
        <span class="text">{card.summary}</span>
      </p>
    </>
  );
}

/** Which field was clicked, and where in its text. */
function editTargetAt(e: MouseEvent, id: string): EditTarget {
  const cardEl = e.currentTarget as HTMLElement;
  const heading = cardEl.querySelector(".heading")!;
  let fieldEl = (e.target as Element).closest(".heading, .summary");
  if (!fieldEl) {
    // Clicked the card's empty space: below the heading means the summary.
    fieldEl = e.clientY > heading.getBoundingClientRect().bottom ? cardEl.querySelector(".summary") : heading;
  }
  const field = fieldEl?.classList.contains("summary") ? "summary" : "heading";
  const textEl = fieldEl?.querySelector(".text");
  const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  const caret = range && textEl && textEl.contains(range.startContainer) ? range.startOffset : undefined;
  return { id, field, caret };
}


/** Grow a textarea to fit its text. */
function fit(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

function CardEditor({ id, card, target, number }: { id: CardId; card: Card; target: EditTarget; number?: number }) {
  const headingRef = useRef<HTMLTextAreaElement>(null);
  const summaryRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    fit(headingRef.current);
    fit(summaryRef.current);
  });

  // Layout effect, not a plain effect: focus must land before the next
  // keystroke, or typing straight after creating a card loses letters.
  useLayoutEffect(() => {
    const el = target.field === "summary" ? summaryRef.current : headingRef.current;
    if (!el) return;
    el.focus();
    const at = target.caret ?? el.value.length;
    el.setSelectionRange(at, at);
  }, [target.field, target.caret]);

  // Leaving the card (not just moving between its two fields) finishes the edit.
  const onBlur = (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    const cardEl = (e.currentTarget as HTMLElement).closest(".card");
    if (next && cardEl?.contains(next)) return;
    if (editing.value?.id === id) stopEditing();
  };

  return (
    <>
      <div class="heading-row">
        {number !== undefined && <span class="num">{number}</span>}
        <textarea
          ref={headingRef}
          class="heading edit"
          rows={1}
          value={card.heading}
          placeholder="Heading"
          aria-label="Heading"
          onInput={(e) => editChange((b) => updateCard(b, id, { heading: e.currentTarget.value.replace(/\s*\n\s*/g, " ") }))}
          onKeyDown={(e) => {
            if (composing(e)) return;
            if (e.key === "Escape" || (e.key === "Enter" && e.ctrlKey)) {
              e.preventDefault();
              stopEditing();
            } else if (e.key === "Enter") {
              e.preventDefault(); // headings are one line: Enter moves on to the summary
              startEditing({ id, field: "summary" });
            }
          }}
          onBlur={onBlur}
        />
      </div>
      <textarea
        ref={summaryRef}
        class="summary edit"
        rows={2}
        value={card.summary}
        placeholder="Summary"
        aria-label="Summary"
        onInput={(e) => editChange((b) => updateCard(b, id, { summary: e.currentTarget.value }))}
        onKeyDown={(e) => {
          if (composing(e)) return;
          if (e.key === "Escape" || (e.key === "Enter" && e.ctrlKey)) {
            e.preventDefault();
            stopEditing();
          }
        }}
        onBlur={onBlur}
      />
    </>
  );
}
