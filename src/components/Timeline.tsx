import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  board,
  clearSelection,
  editChange,
  editing,
  newActBreak,
  newTimelineCard,
  selection,
  startEditing,
  stopEditing,
  timelineZoom,
} from "../store";
import { sceneNumbers, sectionName, type Point } from "../model";
import { MIN_ZOOM, clamp, clampZoom, wheelPixels } from "../geometry";
import { Marquee, boxRect, isBox, type Box } from "./Marquee";
import { renameDivider } from "../ops";
import { draggingIds, timelineIndexAt } from "../drag";
import { CardView, boardUndoKey, useSelectable } from "./CardView";
import { ZoomControls } from "./ZoomControls";
import { TabMenu } from "./TabMenu";
import { MenuAction } from "./Comments";
import { HelpButton } from "./HelpDialog";
import { printBeatSheet } from "../print";

/** The Cards tab's own menu: the timeline as a beat sheet. */
function CardsMenu() {
  return (
    <TabMenu label="Cards" title="Print the beat sheet">
      {(close) => <MenuAction label="Print beat sheet…" keys="Ctrl+P" run={printBeatSheet} close={close} />}
    </TabMenu>
  );
}
import { composing, releaseButtonFocus } from "../dom";

let timelineEl: HTMLElement | null = null;

/** The scene or section nearest a point in the window. */
function nearestItem(el: HTMLElement, p: Point): HTMLElement | null {
  let nearest: HTMLElement | null = null;
  let best = Infinity;
  for (const item of el.querySelectorAll<HTMLElement>(".flow > .slot, .flow > .act")) {
    const r = item.getBoundingClientRect();
    const dx = Math.max(r.left - p.x, 0, p.x - r.right);
    const dy = Math.max(r.top - p.y, 0, p.y - r.bottom);
    if (dx * dx + dy * dy < best) {
      best = dx * dx + dy * dy;
      nearest = item;
    }
  }
  return nearest;
}

/** Draw the timeline's cards at this size. The pane re-renders with it too; this lays it out at once, to measure. */
const applyZoom = (el: HTMLElement, zoom: number) => el.style.setProperty("--tl-zoom", String(zoom));

/** A spot on a scene or section, and where it is in the window. */
interface Anchor {
  item: HTMLElement;
  /** Where on the item, as fractions of its size. */
  fx: number;
  fy: number;
  x: number;
  y: number;
}

/** The spot on the scene or section nearest `p` that's closest to it: `p` itself, or the edge facing it. */
function anchorAt(el: HTMLElement, p: Point): Anchor | null {
  const item = nearestItem(el, p);
  if (!item) return null;
  const r = item.getBoundingClientRect();
  const fx = r.width ? clamp((p.x - r.left) / r.width, 0, 1) : 0;
  const fy = r.height ? clamp((p.y - r.top) / r.height, 0, 1) : 0;
  return { item, fx, fy, x: r.left + fx * r.width, y: r.top + fy * r.height };
}

/**
 * The Ctrl+wheel gesture under way: where the pointer is, what it holds in
 * place, and where that left the scroll. The timeline scrolls in whole
 * pixels, so finding the spot afresh at every step of a pinch would let it
 * creep away from the pointer.
 */
let gesture: { at: Point; anchor: Anchor; left: number; top: number; time: number } | null = null;
/** A pause longer than this ends the gesture. */
const GESTURE_MS = 400;

/**
 * Zoom the timeline. Its rows re-wrap, so it can't zoom around a point the
 * way the scratch area does: instead the scene or section nearest `at` (a
 * point in the window) stays where it is on screen, the timeline scrolling to
 * keep it there. Without a point (the zoom buttons), what's at the top of the
 * view stays there, and so do the buttons themselves while it's scrolled to
 * the top.
 */
export function zoomTimelineTo(zoom: number, at?: Point) {
  const z = clampZoom(zoom);
  const el = timelineEl;
  if (el && z !== timelineZoom.value) {
    const r = el.getBoundingClientRect();
    const g = gesture;
    // The same gesture going on: the pointer hasn't moved, and nothing else has scrolled the timeline since.
    const goingOn =
      g !== null &&
      at !== undefined &&
      g.at.x === at.x &&
      g.at.y === at.y &&
      g.left === el.scrollLeft &&
      g.top === el.scrollTop &&
      performance.now() - g.time < GESTURE_MS &&
      g.anchor.item.isConnected;
    const anchor = g && goingOn ? g.anchor : anchorAt(el, at ?? { x: r.left + r.width / 2, y: r.top });
    applyZoom(el, z);
    if (anchor) {
      const a = anchor.item.getBoundingClientRect();
      el.scrollLeft += a.left + anchor.fx * a.width - anchor.x;
      el.scrollTop += a.top + anchor.fy * a.height - anchor.y;
    }
    gesture = at && anchor ? { at, anchor, left: el.scrollLeft, top: el.scrollTop, time: performance.now() } : null;
  }
  timelineZoom.value = z;
}

/** Zoom out (or in, up to 100%) as far as it takes to see every scene and section without scrolling. */
export function fitTimeline() {
  const el = timelineEl;
  if (!el) return;
  const flow = el.querySelector<HTMLElement>(".flow")!;
  const below = parseFloat(getComputedStyle(el).paddingBottom) || 0;
  // Measured by the rows themselves: a card being edited grows over what's under it, and doesn't count.
  const fits = (pct: number) => {
    applyZoom(el, pct / 100);
    return flow.offsetTop + flow.offsetHeight + below <= el.clientHeight && flow.scrollWidth <= flow.clientWidth;
  };
  // Smaller cards never take more room: look for the biggest size that fits, to the percent. With
  // no scenes there's nothing to shrink; if even the smallest doesn't fit, it's the nearest to it.
  let lo = Math.round(MIN_ZOOM * 100);
  let hi = 100;
  if (!el.querySelector(".flow > .slot") || fits(hi)) lo = hi;
  else if (fits(lo)) {
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
  }
  applyZoom(el, lo / 100);
  el.scrollTop = 0;
  el.scrollLeft = 0;
  gesture = null;
  timelineZoom.value = lo / 100;
}

/** Whether a point in the window is on empty timeline space: not a card, a section, a button or the header. */
const emptyAt = (e: MouseEvent) => {
  // What's under the pointer, not e.target: pointer capture retargets clicks.
  const under = document.elementFromPoint(e.clientX, e.clientY);
  return !!under?.closest(".pane.timeline") && !under.closest(".card, .act, button, textarea, input, .pane-head");
};

/** How far past the top or bottom edge, in pixels, gives the fastest scroll while drawing a box. */
const SCROLL_RAMP = 60;
const SCROLL_MAX = 20; // pixels per frame

/** Timeline items a box (in window coordinates) touches: scenes by their card, sections by their label. */
function itemsInBox(el: HTMLElement, r: ReturnType<typeof boxRect>): string[] {
  const hits: string[] = [];
  for (const item of el.querySelectorAll<HTMLElement>(".flow > .slot, .flow > .act")) {
    const isSection = item.classList.contains("act");
    const face = isSection ? item.querySelector(".act-label, .act-input") : item;
    const id = isSection ? item.dataset.dividerId : item.querySelector<HTMLElement>("[data-card-id]")?.dataset.cardId;
    if (!face || !id) continue;
    const b = face.getBoundingClientRect();
    if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) hits.push(id);
  }
  return hits;
}

/**
 * Left-drag on empty timeline space draws a selection box, as in the scratch
 * area: it selects what it touches (Shift adds to the selection). The box
 * lives in the timeline's scrolled content, so it stays put while the
 * timeline scrolls; holding the pointer past the top or bottom edge scrolls.
 */
function useBoxSelect(ref: { current: HTMLElement | null }) {
  type Drawing = { pointer: number; from: Point; at: Point; limit: Point; base: ReadonlySet<string>; hits: string; frame: number };
  const drawing = useRef<Drawing | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const shown = useRef<Box | null>(null);

  const show = (m: Box | null) => {
    const s = shown.current;
    if (m === s || (m && s && m.x0 === s.x0 && m.y0 === s.y0 && m.x1 === s.x1 && m.y1 === s.y1)) return;
    shown.current = m;
    setBox(m);
  };

  /** Scrolled-content coordinates of a point in the window, kept inside the content. */
  const inContent = (el: HTMLElement, p: Point, limit: Point): Point => {
    const r = el.getBoundingClientRect();
    return { x: clamp(p.x - r.left + el.scrollLeft, 0, limit.x), y: clamp(p.y - r.top + el.scrollTop, 0, limit.y) };
  };

  const update = (scroll: boolean) => {
    const d = drawing.current;
    const el = ref.current;
    if (!d || !el) return;
    const r = el.getBoundingClientRect();
    if (scroll) {
      const past = d.at.y > r.bottom ? d.at.y - r.bottom : d.at.y < r.top ? d.at.y - r.top : 0;
      if (past) el.scrollTop += Math.sign(past) * Math.ceil(SCROLL_MAX * Math.min(1, Math.abs(past) / SCROLL_RAMP));
    }
    const to = inContent(el, d.at, d.limit);
    const m = { x0: d.from.x, y0: d.from.y, x1: to.x, y1: to.y };
    show(m);
    // Back to window coordinates to compare with what's on screen.
    const c = boxRect(m);
    const dx = r.left - el.scrollLeft;
    const dy = r.top - el.scrollTop;
    const hits = isBox(m) ? itemsInBox(el, { left: c.left + dx, right: c.right + dx, top: c.top + dy, bottom: c.bottom + dy }) : [];
    const key = hits.join(" ");
    if (key !== d.hits) {
      d.hits = key;
      selection.value = new Set([...d.base, ...hits]);
    }
  };

  const loop = () => {
    update(true);
    if (drawing.current) drawing.current.frame = requestAnimationFrame(loop);
  };

  const finish = (e: PointerEvent) => {
    const d = drawing.current;
    if (!d || d.pointer !== e.pointerId) return;
    update(false);
    cancelAnimationFrame(d.frame);
    drawing.current = null;
    show(null);
  };

  useEffect(() => () => cancelAnimationFrame(drawing.current?.frame ?? 0), []);

  const onPointerDown = (e: PointerEvent) => {
    const el = ref.current!;
    if (e.button !== 0) return;
    // A press on the timeline's own scrollbar is for scrolling.
    if (e.target === el && (e.offsetX >= el.clientWidth || e.offsetY >= el.clientHeight)) return;
    if (!emptyAt(e)) {
      // The header: a click there still clears the selection.
      const t = e.target as Element;
      if (!e.shiftKey && t.closest(".pane-head") && !t.closest("button")) clearSelection();
      return;
    }
    // preventDefault below keeps focus where it is, so finish any edit by hand.
    stopEditing();
    e.preventDefault();
    releaseButtonFocus();
    window.getSelection()?.removeAllRanges();
    if (!e.shiftKey) clearSelection();
    el.setPointerCapture(e.pointerId);
    const at = { x: e.clientX, y: e.clientY };
    const limit = { x: el.scrollWidth, y: el.scrollHeight };
    drawing.current = { pointer: e.pointerId, from: inContent(el, at, limit), at, limit, base: selection.value, hits: "", frame: 0 };
    drawing.current.frame = requestAnimationFrame(loop);
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drawing.current;
    if (d && d.pointer === e.pointerId) d.at = { x: e.clientX, y: e.clientY };
  };

  const isDrawing = () => drawing.current !== null;
  return { box, isDrawing, handlers: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish } };
}

export function Timeline() {
  const { cards, timeline } = board.value;
  const numbers = sceneNumbers(timeline);
  const ref = useRef<HTMLElement>(null);
  const { box, isDrawing, handlers: boxHandlers } = useBoxSelect(ref);
  const zoom = timelineZoom.value;

  useEffect(() => {
    const el = ref.current!;
    timelineEl = el;
    // Registered by hand, as in the scratch area: Preact's onWheel is
    // passive, and Ctrl+wheel must zoom the timeline, not the whole page.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return; // the wheel alone scrolls, as usual
      e.preventDefault();
      // A box being drawn lies over the rows as they are: zooming would re-wrap them under it.
      if (isDrawing()) return;
      const d = wheelPixels(e, el.clientHeight);
      zoomTimelineTo(timelineZoom.value * Math.exp(-d.y * 0.002), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      timelineEl = null;
    };
  }, []);

  const onDblClick = (e: MouseEvent) => {
    if (!e.shiftKey && emptyAt(e)) newTimelineCard(timelineIndexAt({ x: e.clientX, y: e.clientY }));
  };

  return (
    <section
      ref={ref}
      class="pane timeline"
      aria-label="Timeline"
      style={{ "--tl-zoom": String(zoom) }}
      {...boxHandlers}
      onDblClick={onDblClick}
    >
      <div class="pane-head">
        <div class="pane-label">Timeline</div>
        <ZoomControls
          label="Timeline zoom"
          zoom={zoom}
          zoomTo={(z) => zoomTimelineTo(z)}
          fit={fitTimeline}
          outLabel="Zoom the timeline out"
          inLabel="Zoom the timeline in"
          fitTitle="Fit every scene in view (Ctrl+0)"
        />
        <div class="pane-actions">
          <button type="button" onClick={() => newActBreak()}>
            Add Section
          </button>
          <CardsMenu />
          <HelpButton tab="cards" />
        </div>
      </div>
      <div class="flow">
        {timeline.map((item) =>
          item.type === "divider" ? (
            <ActBreak key={item.id} id={item.id} label={item.label} />
          ) : (
            <div class="slot" key={item.id}>
              <CardView id={item.id} card={cards[item.id]} variant="timeline" number={numbers.get(item.id)} />
            </div>
          ),
        )}
      </div>
      {timeline.length === 0 && <p class="flow-empty">Double-click to add a scene, or drag cards up from Scratch.</p>}
      <Marquee box={box} />
    </section>
  );
}

function ActBreak({ id, label }: { id: string; label: string }) {
  const target = editing.value?.id === id ? editing.value : null;
  const selected = selection.value.has(id);
  const press = useSelectable(id, !!target, () => startEditing({ id }));
  const input = useRef<HTMLInputElement>(null);
  const typed = useRef(false);

  // Focus before the next keystroke arrives (see CardEditor).
  useLayoutEffect(() => {
    if (!target || !input.current) return;
    typed.current = false;
    input.current.focus();
    if (target.selectAll) input.current.select();
  }, [target?.id]);

  const dragged = draggingIds.value.has(id);
  return (
    <div
      class={`act${selected ? " selected" : ""}${dragged ? " dragged" : ""}`}
      data-divider-id={id}
      {...press}
      onDblClick={() => !target && startEditing({ id })}
    >
      {target ? (
        <input
          ref={input}
          class="act-input"
          value={label}
          aria-label="Section name"
          size={Math.max(8, label.length + 1)}
          onInput={(e) => {
            typed.current = true;
            editChange((b) => renameDivider(b, id, e.currentTarget.value));
          }}
          onKeyDown={(e) => {
            if (composing(e) || boardUndoKey(e, typed.current)) return;
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              stopEditing();
            }
          }}
          onBlur={() => editing.value?.id === id && stopEditing()}
        />
      ) : (
        <span class="act-label">{sectionName(label)}</span>
      )}
    </div>
  );
}
