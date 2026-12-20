import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import { useEscape } from "./Menu";

let nextId = 0;

/** A dialog over the board. Esc or clicking outside closes it. */
export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ComponentChildren }) {
  useEscape(true, onClose);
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
