// Where the mouse is, for keys that act on "the area under the pointer"
// (Ctrl+V, Ctrl+A).

import type { Point } from "./model";

let pointer: Point | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (e) => (pointer = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });
  document.documentElement.addEventListener("pointerleave", () => (pointer = null));
}

/** The pointer's last position in the window, or null if it's outside it. */
export const pointerAt = () => pointer;

export type Area = "timeline" | "scratch";

/** Which pane the pointer is over, if either. */
export function pointerArea(): Area | null {
  if (!pointer) return null;
  if (isOver(document.querySelector(".scratch .viewport"), pointer)) return "scratch";
  if (isOver(document.querySelector(".pane.timeline"), pointer)) return "timeline";
  return null;
}

/**
 * Presses that draw a box or pan call preventDefault, which leaves focus
 * where it was. If that's a button clicked earlier, Enter (edit the
 * selection) would press it again: let go of it.
 */
export function releaseButtonFocus() {
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
}

export function isOver(el: Element | null, p: Point | null) {
  if (!el || !p) return false;
  const r = el.getBoundingClientRect();
  return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;
}
