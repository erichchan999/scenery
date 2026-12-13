// Small DOM helpers shared by the components and the board's own key,
// clipboard and pointer handling.

import type { Point } from "./model";

/** A text box or other editable element: its keys and clipboard are its own. */
export const isTextField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable);

/**
 * True while an input method (Japanese, Chinese, Korean…) is composing text:
 * its Enter confirms the conversion and its Esc cancels it, so they aren't ours.
 */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

/** Whether a point in the window is over an element. */
export function isOver(el: Element | null, p: Point | null) {
  if (!el || !p) return false;
  const r = el.getBoundingClientRect();
  return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;
}

/**
 * Presses that draw a box or pan call preventDefault, which leaves focus
 * where it was. If that's a button clicked earlier, Enter (edit the
 * selection) would press it again: let go of it.
 */
export function releaseButtonFocus() {
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
}
