/** A selection box from where the drag started to where the pointer is. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

/** Below this much movement it was a click, not a box. */
export const isBox = (m: Box | null): m is Box => !!m && Math.abs(m.x1 - m.x0) + Math.abs(m.y1 - m.y0) > 3;

export const boxRect = (m: Box) => ({
  left: Math.min(m.x0, m.x1),
  top: Math.min(m.y0, m.y1),
  right: Math.max(m.x0, m.x1),
  bottom: Math.max(m.y0, m.y1),
});

export function Marquee({ box }: { box: Box | null }) {
  if (!isBox(box)) return null;
  const r = boxRect(box);
  return (
    <div class="marquee" style={{ left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` }} />
  );
}
