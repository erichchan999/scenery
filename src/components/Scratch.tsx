import { useEffect, useRef, useState } from "preact/hooks";
import { board, camera, clearSelection, newScratchCard, selection, stopEditing } from "../store";
import { SCRATCH_CARD, type Point } from "../model";
import { clamp, fitRects, toWorld, wheelPixels, zoomAt, type Camera } from "../geometry";
import { CardView } from "./CardView";
import { Marquee, boxRect, type Box } from "./Marquee";
import { releaseButtonFocus } from "../dom";
import { ZoomControls } from "./ZoomControls";
import { EmptyScratch } from "./EmptyAreas";

/** Spacing of the background's dots at 100%, and the least there is on screen between them. */
const GRID = 24;
const MIN_GRID = 16;

/**
 * The dots at this camera: where cards' corners go, so they move with them.
 * Zooming out, every second one fades away before they'd get too close.
 */
function gridStyle({ pan, zoom }: Camera) {
  let step = GRID * zoom;
  while (step < MIN_GRID) step *= 2;
  return {
    "--grid-step": `${step}px`,
    "--grid-fine": `${clamp((step - MIN_GRID) / (GRID - MIN_GRID), 0, 1) * 100}%`,
    backgroundPosition: `${pan.x - step}px ${pan.y - step}px, ${pan.x - step / 2}px ${pan.y - step / 2}px`,
  };
}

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

/** Where a new card goes for a point in the window: centred on it, in world units. */
export function scratchSpotAt(p: Point): Point {
  const r = viewportEl ? viewportEl.getBoundingClientRect() : { left: 0, top: 0 };
  const w = toWorld({ x: p.x - r.left, y: p.y - r.top }, camera.value);
  return { x: Math.round(w.x - SCRATCH_CARD.w / 2), y: Math.round(w.y - SCRATCH_CARD.h / 2) };
}

function zoomScratchBy(factor: number) {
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
    // The wheel zooms around the pointer, with Ctrl or without. Registered by
    // hand: Preact's onWheel is passive, and we must stop Ctrl+wheel from
    // zooming the whole page.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // The wheel is the button that pans, and easily turns while it's held; and
      // a box being drawn lies over the cards as they are.
      if (pan.current || box.current) return;
      const d = wheelPixels(e, el.clientHeight);
      const cam = camera.value;
      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || d.y === 0)) {
        // Shift+wheel, or a wheel that tilts, scrolls sideways.
        camera.value = { ...cam, pan: { x: cam.pan.x - (d.x || d.y), y: cam.pan.y } };
        return;
      }
      const r = el.getBoundingClientRect();
      camera.value = zoomAt(cam, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-d.y * 0.002));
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
    releaseButtonFocus();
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
      const cam = camera.value;
      const c = boxRect(m);
      const a = toWorld({ x: c.left, y: c.top }, cam);
      const z = toWorld({ x: c.right, y: c.bottom }, cam);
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
    // Its release doesn't paste: see installClipboard.
  };

  // Writing past the edge, the browser scrolls to the caret. The camera takes that over: scrolled
  // as well as panned, everything here would be off by as much, and the name out of its corner.
  const onScroll = () => {
    const el = ref.current!;
    if (!el.scrollLeft && !el.scrollTop) return;
    const { pan, zoom } = camera.value;
    camera.value = { zoom, pan: { x: pan.x - el.scrollLeft, y: pan.y - el.scrollTop } };
    el.scrollTo(0, 0);
  };

  const onDblClick = (e: MouseEvent) => {
    if (e.shiftKey || (e.target as Element).closest(".card")) return;
    newScratchCard(scratchSpotAt({ x: e.clientX, y: e.clientY }));
  };

  const { cards, scratch } = board.value;
  const { pan: offset, zoom } = camera.value;
  return (
    <section class="pane scratch" aria-label="Scratch area">
      <div
        ref={ref}
        class="viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onDblClick={onDblClick}
        onScroll={onScroll}
        // Stop Windows' middle-click autoscroll from taking over.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        style={{ ...gridStyle(camera.value), "--zoom": zoom }}
      >
        {/* On the board itself: cards lie over it. */}
        <div class="pane-label">Scratch</div>
        <div class="world" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
          {Object.entries(scratch).map(([id, p]) => (
            <div class="placed" key={id} style={{ left: `${p.x}px`, top: `${p.y}px` }}>
              <CardView id={id} card={cards[id]} variant="scratch" />
            </div>
          ))}
        </div>
        {Object.keys(scratch).length === 0 && <EmptyScratch />}
        <Marquee box={marquee} />
      </div>
      <ZoomControls
        label="Scratch area zoom"
        zoom={zoom}
        zoomTo={(z) => zoomScratchBy(z / zoom)}
        fit={fitScratch}
        outLabel="Zoom out"
        inLabel="Zoom in"
        fitTitle="Fit all cards (Ctrl+0)"
        wheel="wheel"
      />
    </section>
  );
}
