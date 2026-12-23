import type { ComponentChildren, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { composing } from "../dom";
import { backToScript } from "../scriptHandle";
import { CloseIcon } from "./icons";
import { useEscape } from "./Menu";

let nextId = 0;

/** What Tab stops at. */
const STOPS = "button, input, select, textarea, a[href]";

/**
 * The keyboard belongs to a dialog while it's open: in it from the start (on
 * the dialog itself, unless it puts it on something), Tab going round what's
 * in it, and nothing typed reaching what's behind. Closed, it goes back where
 * it was, unless closing has sent it somewhere already.
 */
export function useKeyboardIn(dialog: RefObject<HTMLElement | null>) {
  const before = useRef(document.activeElement).current;
  useLayoutEffect(() => {
    const root = dialog.current!;
    const inside = () => root.contains(document.activeElement);
    if (!inside()) root.focus({ preventScroll: true });
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || composing(e)) return;
      const stops = [...root.querySelectorAll<HTMLElement>(STOPS)].filter((el) => !el.matches(":disabled") && el.checkVisibility());
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const leaving = e.shiftKey ? at <= 0 : at === stops.length - 1;
      if (inside() && !leaving) return;
      e.preventDefault();
      stops.at(e.shiftKey ? -1 : 0)?.focus();
    };
    window.addEventListener("keydown", tab, true);
    return () => {
      window.removeEventListener("keydown", tab, true);
      if (!inside() || !(before instanceof HTMLElement) || !before.isConnected) return;
      if (before.classList.contains("script-text")) backToScript();
      else before.focus({ preventScroll: true });
    };
  }, []);
}

/**
 * Something to do once what's just been changed is drawn (give a box the
 * keyboard, say): at once, not a frame later, as a key pressed before then
 * would go nowhere.
 */
export function useOnceDrawn(): (fn: () => void) => void {
  const next = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const fn = next.current;
    next.current = null;
    fn?.();
  });
  return (fn) => (next.current = fn);
}

/**
 * A dialog over the board. Esc, its ×, or clicking outside closes it.
 * `says`: it's a question, and this is what comes of it.
 */
export function Modal({ title, says, onClose, wide, children }: { title: string; says?: string; onClose: () => void; wide?: boolean; children: ComponentChildren }) {
  const dialog = useRef<HTMLDivElement>(null);
  useEscape(true, onClose);
  useKeyboardIn(dialog);
  const id = useRef(`modal-title-${++nextId}`).current;
  const pressOutside = (e: MouseEvent) => {
    if (e.target !== e.currentTarget) return;
    e.preventDefault(); // it would take the keyboard from where closing puts it back
    onClose();
  };
  return (
    <div class="modal-backdrop" onMouseDown={pressOutside}>
      <div
        ref={dialog}
        class={`modal${wide ? " wide" : says ? " question" : ""}`}
        role={says ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={id}
        aria-describedby={says && `${id}-says`}
        tabIndex={-1}
      >
        <header class="modal-head">
          <h2 id={id}>{title}</h2>
          <button type="button" class="icon-btn" aria-label="Close" title="Close (Esc)" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </header>
        {says && (
          <p id={`${id}-says`} class="modal-says">
            {says}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
