import { useEffect, useRef, useState } from "preact/hooks";
import { board, camera, clearSelection, newScratchCard, selection, stopEditing } from "../store";
import { SCRATCH_CARD, type Point } from "../model";
import { fitRects, toWorld, wheelPixels, zoomAt } from "../geometry";
import { CardView } from "./CardView";
import { Marquee, type Box } from "./Marquee";

const GRID = 24; // background dot spacing at 100%
const ZOOM_STEP = 1.25;

let viewportEl: HTMLDivElement | null = null;

function viewportCenter(): Point {
  return viewportEl ? { x: viewportEl.clientWidth / 2, y: viewportEl.clientHeight / 2 } : { x: 0, y: 0 };
}

/** Zoom out (or in, up to 100%) so every scratch card is in view. */
export function fitScratch() {
  if (!viewportEl) return;
  const rects = Object.values(board.value.scratch).map((p) => ({ ...p, w: SCRATCH_CARD.w, h: SCRATCH_CARD.h }));
  camera.value = fitRects(rects, { w: viewportEl.clientWidth, h: viewportEl.clientHeight });
}

export function zoomScratchBy(factor: number) {
  camera.value = zoomAt(camera.value, viewportCenter(), factor);
}

export function Scratch() {
  const ref = useRef<HTMLDivElement>(null);
  const pan = useRef<{ pointer: number; from: Point; start: Point } | null>(null);
  const box = useRef<{ pointer: number; from: Point; base: ReadonlySet<string> } | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);

  useEffect(() => {
    const el = ref.current!;
    viewportEl = el;
    // Registered by hand: Preact's onWheel is passive, and we must stop
    // Ctrl+wheel from zooming the whole page.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = wheelPixels(e, el.clientHeight);
      const cam = camera.value;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        camera.value = zoomAt(cam, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-d.y * 0.002));
      } else {
        // Shift+wheel on a mouse scrolls sideways.
        const [dx, dy] = e.shiftKey && d.x === 0 ? [d.y, 0] : [d.x, d.y];
        camera.value = { ...cam, pan: { x: cam.pan.x - dx, y: cam.pan.y - dy } };
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      viewportEl = null;
    };
  }, []);

  // Middle-drag anywhere pans. Left-drag on empty background draws a
  // selection box (Shift adds to what's already selected); a plain left
  // click there clears the selection.
  const onPointerDown = (e: PointerEvent) => {
    const onCard = (e.target as Element).closest(".card");
    if (!(e.button === 1 || (e.button === 0 && !onCard))) return;
    // preventDefault below keeps focus where it is, so finish any edit by hand.
    stopEditing();
    e.preventDefault();
    ref.current!.setPointerCapture(e.pointerId);
    if (e.button === 0) {
      if (!e.shiftKey) clearSelection();
      const r = ref.current!.getBoundingClientRect();
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      box.current = { pointer: e.pointerId, from: at, base: selection.value };
      setMarquee({ x0: at.x, y0: at.y, x1: at.x, y1: at.y });
      return;
    }
    ref.current!.classList.add("panning");
    pan.current = { pointer: e.pointerId, from: { x: e.clientX, y: e.clientY }, start: camera.value.pan };
  };
  const onPointerMove = (e: PointerEvent) => {
    const b = box.current;
    if (b && b.pointer === e.pointerId) {
      const r = ref.current!.getBoundingClientRect();
      const m = { x0: b.from.x, y0: b.from.y, x1: e.clientX - r.left, y1: e.clientY - r.top };
      setMarquee(m);
      // Add every card the box touches to what was selected before.
      const cam = camera.value;
      const a = toWorld({ x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1) }, cam);
      const z = toWorld({ x: Math.max(m.x0, m.x1), y: Math.max(m.y0, m.y1) }, cam);
      const hit = Object.entries(board.value.scratch)
        .filter(([, p]) => p.x < z.x && p.x + SCRATCH_CARD.w > a.x && p.y < z.y && p.y + SCRATCH_CARD.h > a.y)
        .map(([id]) => id);
      selection.value = new Set([...b.base, ...hit]);
      return;
    }
    const p = pan.current;
    if (!p || p.pointer !== e.pointerId) return;
    camera.value = { ...camera.value, pan: { x: p.start.x + e.clientX - p.from.x, y: p.start.y + e.clientY - p.from.y } };
  };
  const endPan = (e: PointerEvent) => {
    if (box.current?.pointer === e.pointerId) {
      box.current = null;
      setMarquee(null);
    }
    if (pan.current?.pointer !== e.pointerId) return;
    pan.current = null;
    ref.current!.classList.remove("panning");
    // On Linux, releasing the middle button pastes the text last selected
    // anywhere (even on a page with nothing editable, it's a paste event),
    // which our paste handler would turn into new cards. The middle button
    // pans here, so its release does nothing else.
    e.preventDefault();
  };

  // Double-click empty space: new card centred on the pointer, ready to type.
  const onDblClick = (e: MouseEvent) => {
    if ((e.target as Element).closest(".card")) return;
    const r = ref.current!.getBoundingClientRect();
    const p = toWorld({ x: e.clientX - r.left, y: e.clientY - r.top }, camera.value);
    newScratchCard({ x: Math.round(p.x - SCRATCH_CARD.w / 2), y: Math.round(p.y - SCRATCH_CARD.h / 2) });
  };

  const { cards, scratch } = board.value;
  const { pan: offset, zoom } = camera.value;
  return (
    <section class="pane scratch" aria-label="Scratch area">
      <div class="pane-label">Scratch</div>
      <div
        ref={ref}
        class="viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onDblClick={onDblClick}
        // Stop Windows' middle-click autoscroll from taking over.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        style={{
          backgroundSize: `${GRID * zoom}px ${GRID * zoom}px`,
          backgroundPosition: `${offset.x}px ${offset.y}px`,
        }}
      >
        <div class="world" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
          {Object.entries(scratch).map(([id, p]) => (
            <div class="placed" key={id} style={{ left: `${p.x}px`, top: `${p.y}px` }}>
              <CardView id={id} card={cards[id]} variant="scratch" />
            </div>
          ))}
        </div>
        {Object.keys(scratch).length === 0 && <p class="scratch-empty">Double-click anywhere here to jot down an idea.</p>}
        <Marquee box={marquee} />
      </div>
      <div class="zoom-controls" role="toolbar" aria-label="Zoom">
        <button type="button" title="Zoom out (Ctrl+wheel)" aria-label="Zoom out" onClick={() => zoomScratchBy(1 / ZOOM_STEP)}>
          −
        </button>
        <button type="button" class="pct" title="Back to 100%" onClick={() => zoomScratchBy(1 / zoom)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" title="Zoom in (Ctrl+wheel)" aria-label="Zoom in" onClick={() => zoomScratchBy(ZOOM_STEP)}>
          +
        </button>
        <button type="button" title="Fit all cards (Ctrl+0)" onClick={fitScratch}>
          Fit
        </button>
      </div>
    </section>
  );
}
