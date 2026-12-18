import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

let nextId = 0;

/** A dialog over the board. Esc or clicking outside closes it. */
export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ComponentChildren }) {
  // Listening from the moment it's drawn (a plain effect waits for the next frame, and Esc can come first).
  useLayoutEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation(); // don't also clear the selection
      onClose();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onClose]);

  const id = useRef(`modal-title-${++nextId}`).current;
  return (
    <div class="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
