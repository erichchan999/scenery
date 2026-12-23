import { useRef } from "preact/hooks";
import type { RefObject } from "preact";
import { split } from "../store";
import { DEFAULT_SPLIT, MAX_SPLIT, MIN_SPLIT, clampSplit } from "../geometry";

/** The draggable bar between timeline and scratch area. Double-click resets it. */
export function SplitBar({ container }: { container: RefObject<HTMLElement | null> }) {
  const dragging = useRef<number | null>(null);

  const setFromPointer = (clientY: number) => {
    const r = container.current!.getBoundingClientRect();
    split.value = clampSplit((clientY - r.top) / r.height);
  };

  return (
    <div
      class="splitbar"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize timeline and scratch area"
      aria-valuemin={MIN_SPLIT * 100}
      aria-valuemax={MAX_SPLIT * 100}
      aria-valuenow={Math.round(split.value * 100)}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        dragging.current = e.pointerId;
      }}
      onPointerMove={(e) => dragging.current === e.pointerId && setFromPointer(e.clientY)}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
      onDblClick={() => (split.value = DEFAULT_SPLIT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          split.value = clampSplit(split.value + (e.key === "ArrowUp" ? -0.05 : 0.05));
        }
      }}
    />
  );
}
