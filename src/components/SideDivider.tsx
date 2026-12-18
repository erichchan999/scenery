import { useRef } from "preact/hooks";
import { signal } from "@preact/signals";
import type { RefObject } from "preact";
import { showLayout, sideSplit } from "../store";
import { DEFAULT_SIDE_SPLIT, MAX_SIDE_SPLIT, MIN_SIDE_SPLIT, clampSideSplit } from "../geometry";
import type { Tab } from "../model";

/** Past this share of the width from an edge, letting go hides the side there. */
const HIDE_AT = 0.08;

/** The side a drag of the divider would hide if let go now. */
export const hiding = signal<Tab | null>(null);

/**
 * The bar between the cards and the script, side by side. Drag it to share
 * the width out, or right up to an edge to hide that side (letting go there
 * shows the other alone; Both brings it back as it was). Double-click: half
 * each.
 */
export function SideDivider({ container }: { container: RefObject<HTMLElement | null> }) {
  const drag = useRef<{ pointer: number; from: number } | null>(null);

  const share = (clientX: number) => {
    const r = container.current!.getBoundingClientRect();
    return (clientX - r.left) / r.width;
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    const hide = hiding.value;
    hiding.value = null;
    if (!d || !hide) return;
    sideSplit.value = d.from; // as it was, for when both show again
    showLayout(hide === "cards" ? "script" : "cards");
  };

  return (
    <div
      class="side-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the cards and the script"
      aria-valuemin={MIN_SIDE_SPLIT * 100}
      aria-valuemax={MAX_SIDE_SPLIT * 100}
      aria-valuenow={Math.round(sideSplit.value * 100)}
      tabIndex={0}
      title="Drag to resize, or to an edge to hide that side. Double-click to share it evenly."
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { pointer: e.pointerId, from: sideSplit.value };
      }}
      onPointerMove={(e) => {
        if (drag.current?.pointer !== e.pointerId) return;
        const x = share(e.clientX);
        hiding.value = x < HIDE_AT ? "cards" : x > 1 - HIDE_AT ? "script" : null;
        sideSplit.value = clampSideSplit(x);
      }}
      onPointerUp={end}
      onPointerCancel={() => {
        if (drag.current) sideSplit.value = drag.current.from;
        drag.current = null;
        hiding.value = null;
      }}
      onDblClick={() => (sideSplit.value = DEFAULT_SIDE_SPLIT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          sideSplit.value = clampSideSplit(sideSplit.value + (e.key === "ArrowLeft" ? -0.05 : 0.05));
        }
      }}
    />
  );
}
