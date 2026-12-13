import { useLayoutEffect, useRef } from "preact/hooks";
import type { Card, CardId } from "../model";
import { updateCard } from "../ops";
import { armDrag, draggingIds } from "../drag";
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

/**
 * One index card. Click selects it; clicking the text of a card that's
 * already selected (or double-clicking, or Enter) edits it in place.
 */
export function CardView({ id, card, variant, number }: Props) {
  const target = editing.value?.id === id ? editing.value : null;
  const selected = selection.value.has(id);
  const wasOnlySelection = useRef(false);

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || target) return;
    wasOnlySelection.current = selection.value.size === 1 && selected;
    if (e.shiftKey) toggleSelected(id);
    else if (!selected) selectOnly(id);
    armDrag(e, id, e.currentTarget as HTMLElement);
  };
  const onClick = (e: MouseEvent) => {
    if (e.shiftKey || target) return;
    if (wasOnlySelection.current) startEditing(editTargetAt(e, id));
    else selectOnly(id); // a plain click on one of several selected cards narrows to it
  };
  const onDblClick = (e: MouseEvent) => {
    if (!e.shiftKey && !target) startEditing(editTargetAt(e, id));
  };

  const style = card.color ? { "--c": `var(--${card.color})` } : undefined;
  const dragged = draggingIds.value.has(id);
  const cls = ["card", variant, selected && "selected", target && "editing", dragged && "dragged"].filter(Boolean).join(" ");
  return (
    <article
      class={cls}
      data-card-id={id}
      style={style}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onDblClick={onDblClick}
    >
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
        {card.heading ? <span class="text">{card.heading}</span> : <span class="placeholder">Untitled</span>}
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

/**
 * True while an input method (Japanese, Chinese, Korean…) is composing text:
 * its Enter confirms the conversion and its Esc cancels it, so they aren't ours.
 */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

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
