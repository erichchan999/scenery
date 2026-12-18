import { useEffect, useRef } from "preact/hooks";
import { signal } from "@preact/signals";
import type { RefObject } from "preact";
import { arrangeTabs, groups, sideSplit, tab } from "../store";
import { DEFAULT_SIDE_SPLIT, MAX_SIDE_SPLIT, MIN_SIDE_SPLIT, clampSideSplit } from "../geometry";
import { shownIn } from "../tabs";

/** Past this share of the width from an edge, letting go hides the side there. */
const HIDE_AT = 0.08;

/** The side (0 the left, 1 the right) a drag of the divider would hide if let go now. */
export const hiding = signal<number | null>(null);

/**
 * The bar between the two sides. Drag it to share the width out, or right up
 * to an edge to hide that side (letting go there puts its tab in with the
 * other's, which shows; splitting them again brings it back as it was).
 * Double-click: half each.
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
    if (!d || hide === null) return;
    sideSplit.value = d.from; // as it was, for when both show again
    const g = groups.value;
    arrangeTabs([g.flat()], shownIn(g[1 - hide], tab.value));
  };
  const cancel = () => {
    if (drag.current) sideSplit.value = drag.current.from;
    drag.current = null;
    hiding.value = null;
  };
  // Gone mid-drag (Ctrl+\): as if cancelled, so no side is left saying it's about to hide.
  useEffect(() => cancel, []);

  return (
    <div
      class="side-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the two sides"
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
        hiding.value = x < HIDE_AT ? 0 : x > 1 - HIDE_AT ? 1 : null;
        sideSplit.value = clampSideSplit(x);
      }}
      onPointerUp={end}
      onPointerCancel={cancel}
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
