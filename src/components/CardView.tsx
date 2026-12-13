import { useLayoutEffect, useRef } from "preact/hooks";
import { UNTITLED, type Card, type CardId, type ColorName } from "../model";
import { updateCard } from "../ops";
import { armDrag, draggingIds } from "../drag";
import { composing, historyKey } from "../dom";
import {
  editChange,
  editing,
  selectOnly,
  selection,
  startEditing,
  stopEditing,
  toggleSelected,
  undo,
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

/** What's written on a card, with its scene number beside it in the timeline. */
export function CardFace({ card, number }: { card: Card; number?: number }) {
  return (
    <p class="body" title={card.text.trim() ? card.text : undefined}>
      {number !== undefined && <span class="num">{number}</span>}
      {card.text.trim() ? <span class="text">{card.text}</span> : <span class="placeholder">{UNTITLED}</span>}
    </p>
  );
}

/** The card, with the caret where in its text was clicked (the end, if past it). */
function editTargetAt(e: MouseEvent, id: string): EditTarget {
  const textEl = (e.currentTarget as HTMLElement).querySelector(".text");
  const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  const caret = range && textEl && textEl.contains(range.startContainer) ? range.startOffset : undefined;
  return { id, caret };
}

/** Grow a textarea to fit its text. */
function fit(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

/**
 * Ctrl+Z in a text box that nothing has been typed into: it has nothing of
 * its own to undo, so it's the board's (taking back a card just made by
 * mistake, say). Returns whether it was. Redo there stays the text box's:
 * making something has just cleared the board's redo.
 */
export function boardUndoKey(e: KeyboardEvent, typed: boolean): boolean {
  if (typed || historyKey(e) !== "undo") return false;
  e.preventDefault();
  undo();
  return true;
}

function CardEditor({ id, card, target, number }: { id: CardId; card: Card; target: EditTarget; number?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const typed = useRef(false);

  useLayoutEffect(() => fit(ref.current));

  // Layout effect, not a plain effect: focus must land before the next
  // keystroke, or typing straight after creating a card loses letters.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const at = target.caret ?? el.value.length;
    el.setSelectionRange(at, at);
  }, [target]);

  return (
    <div class="body">
      {number !== undefined && <span class="num">{number}</span>}
      <textarea
        ref={ref}
        class="edit"
        rows={1}
        value={card.text}
        placeholder="Write something"
        aria-label="Card text"
        onInput={(e) => {
          typed.current = true;
          editChange((b) => updateCard(b, id, { text: e.currentTarget.value }));
        }}
        onKeyDown={(e) => {
          if (composing(e) || boardUndoKey(e, typed.current)) return;
          // Enter is a new line; Escape or Ctrl+Enter finishes.
          if (e.key === "Escape" || (e.key === "Enter" && e.ctrlKey)) {
            e.preventDefault();
            stopEditing();
          }
        }}
        onBlur={() => editing.value?.id === id && stopEditing()}
      />
    </div>
  );
}
