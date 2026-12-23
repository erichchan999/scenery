// Where the mouse is, for keys that act on "the area under the pointer"
// (Ctrl+V, Ctrl+A); and presses that do nothing: on a button that's off, and
// the second of a double click, on what the first brought up.

import type { Point } from "./model";
import { isOver } from "./dom";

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

// ---------- Presses that do nothing ----------

if (typeof window !== "undefined") {
  // A button that's off gets no mousedown, for `keep` to see to: it would take the keyboard from where it is, for nothing.
  window.addEventListener("pointerdown", (e) => e.target instanceof Element && e.target.closest("button:disabled") && e.preventDefault(), true);
}

// A double click's second click does nothing to what has only just come up
// under the pointer. The first may have opened a project or a dialog, closed
// a menu, or taken away what was clicked, with the next one moving up in its
// place: whatever is there by the second isn't what was meant.

/** What a click is on: the first of these that what's under the pointer is in. */
const PLACES = [
  'button, [role="option"], .card, .divider, .side-margin > *', // things to click
  ".menu, .add-menu, .banner, .modal-backdrop", // what comes and goes
  ".pane, .script-text, .script-scroll, .side-margin, .compare, .app, .start", // parts of the window
].join(", ");

const placeOf = (e: Event) => (e.target instanceof Element ? e.target.closest(PLACES) : null);

/** The last few presses, the latest first: where and when each was, which of a few quick ones it was, and what it was on. */
let presses: (Point & { at: number; nth: number; place: Element | null })[] = [];

/** Whether `e` comes of the `nth` of a few quick clicks, and the first was on something else. */
const isStray = (e: Event, nth: number) => nth > 1 && presses.length > 0 && presses[Math.min(nth, presses.length) - 1].place !== placeOf(e);

if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (e) => {
      // Which of a few quick clicks this one's from, the browser says only from the next event on: go by how soon, and how near, it is.
      const last = presses[0];
      const again = last && e.timeStamp - last.at < 500 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 5;
      const nth = again ? last.nth + 1 : 1;
      presses = [{ x: e.clientX, y: e.clientY, at: e.timeStamp, nth, place: placeOf(e) }, ...presses.slice(0, 3)];
      if (isStray(e, nth)) e.stopImmediatePropagation();
    },
    true,
  );
  for (const type of ["mousedown", "click", "dblclick"] as const) {
    window.addEventListener(
      type,
      (e) => {
        if (!isStray(e, e.detail)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
  }
}
