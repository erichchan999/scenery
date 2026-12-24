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

/**
 * The key of a Ctrl (or Cmd) shortcut, lowercase. On a non-Latin layout
 * Ctrl+S types "Ctrl+ы" (and on AZERTY Ctrl+0 is "Ctrl+à"): go by where the
 * key is instead. Not with Alt: on Windows AltGr is Ctrl+Alt, and AltGr+S is
 * how Polish types "ś". ("" when Chrome fills in a text box with something it
 * offered: that comes as a key press too, with no key.)
 */
export function shortcutKey(e: KeyboardEvent): string {
  if (!e.key) return "";
  const byPlace = (e.ctrlKey || e.metaKey) && !e.altKey && !/^[a-z0-9]$/i.test(e.key) && /^(Key[A-Z]|Digit\d)$/.test(e.code);
  return byPlace ? e.code.slice(-1).toLowerCase() : e.key.toLowerCase();
}

/** Ctrl+Z is undo; Ctrl+Y or Ctrl+Shift+Z, redo. */
export function historyKey(e: KeyboardEvent): "undo" | "redo" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = shortcutKey(e);
  if (key === "z") return e.shiftKey ? "redo" : "undo";
  return key === "y" ? "redo" : null;
}

const highlights = typeof CSS !== "undefined" && "highlights" in CSS ? CSS.highlights : null;

/** Mark some text with a named highlight (styled in styles/script.css and margin.css); with no ranges, unmark it. Of two on the same text, the higher `priority` shows. */
export function highlight(name: string, ranges: readonly Range[] = [], priority = 0) {
  if (!highlights) return;
  if (!ranges.length) return void highlights.delete(name);
  const marked = new Highlight(...ranges);
  marked.priority = priority;
  highlights.set(name, marked);
}

/** How something's scrolled to: gliding there, or at once for whoever has asked for less movement. */
export const gliding = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Keep the keyboard (and the selection) where it is when a button's pressed: its onMouseDown. */
export const keep = (e: MouseEvent) => e.preventDefault();

/** The text at a point in the window: the node it's in, and how far into it. Browsers have one way of asking or the other. */
export function textAt(p: Point): { node: Node; offset: number } | null {
  const c = document.caretPositionFromPoint?.(p.x, p.y);
  if (c) return { node: c.offsetNode, offset: c.offset };
  const r = document.caretRangeFromPoint?.(p.x, p.y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}

/** Whether what's being dragged is files, from outside the window. */
export const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;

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

/**
 * Ctrl+1 … Ctrl+7 (or Alt+1 … Alt+7, except on a Mac): which of the
 * script's elements, by its place in the toolbar (0 for the first). Null
 * for any other key.
 */
export function elementKey(e: KeyboardEvent): number | null {
  const mod = e.ctrlKey || e.metaKey;
  if (e.shiftKey || mod === e.altKey || !/^Digit[1-7]$/.test(e.code)) return null;
  // On a Mac, Option with a digit types a character (Option+3 is # on a UK keyboard): that's typing.
  if (e.altKey && isMac()) return null;
  return Number(e.code.slice(5)) - 1;
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform);

/**
 * Ctrl+Alt+M (comment) or Ctrl+Alt+N (note); Cmd+Option on a Mac.
 * Elsewhere Ctrl+Alt is also AltGr, which types a letter on many keyboards
 * (AltGr+N is "ń" on a Polish one): where it does, it's typing, and the letter goes in.
 */
export function commentKey(e: KeyboardEvent): "comment" | "note" | null {
  const mac = isMac();
  if (!(mac ? e.metaKey : e.ctrlKey) || !e.altKey || e.shiftKey) return null;
  const letter = mac ? e.code.replace(/^Key/, "").toLowerCase() : e.key.toLowerCase();
  return letter === "m" ? "comment" : letter === "n" ? "note" : null;
}
