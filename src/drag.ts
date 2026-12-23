// Dragging cards and dividers: within the scratch area, within the
// timeline, and between the two. One controller for all of it.
//
// While dragging, the originals stay where they are (dimmed) and a preview
// follows the pointer. Nothing changes on the board until the drop, which
// is a single undo step. Esc cancels, and so does anything that takes what's
// dragged off the board (Delete, Ctrl+X, Ctrl+Z).
//
// A divider takes its cards with it (all those up to the next divider), and
// goes only before or after another's, never in among them.

import { signal } from "@preact/signals";
import { SCRATCH_CARD, TIMELINE_CARD, type Point } from "./model";
import { toWorld, type Rect } from "./geometry";
import { isOver } from "./dom";
import { idTaken, moveToScratch, moveToTimeline, orderedDragIds, scratchDropLayout, withSections } from "./ops";
import { sectionInsertion, timelineInsertion } from "./dropTarget";
import { board, camera, change, selection, timelineZoom } from "./store";

/** How far the pointer must move before a press becomes a drag. */
const THRESHOLD = 4;
/** Size of a divider in the drag preview. */
const DIVIDER_GHOST = { w: 150, h: 30 };
/** Offset between cards in the stacked preview over the timeline. */
const STACK_STEP = 6;
const STACK_MAX = 5;
/** Dragging this close to the timeline's top or bottom edge scrolls it... */
const EDGE = 28;
const MAX_SCROLL = 12;
/** ...after lingering there this long, so merely passing through on the way in doesn't. */
const EDGE_DWELL_MS = 250;

export interface GhostItem {
  id: string;
  kind: "card" | "divider";
  variant: "timeline" | "scratch";
  /** Top-left in screen coordinates. */
  x: number;
  y: number;
  /** Unscaled size; drawn at `scale`. */
  w: number;
  h: number;
  scale: number;
}

export interface DragView {
  /** Drawn in order: the grabbed item last, on top. */
  ghost: GhostItem[];
  /** False when releasing here would do nothing. */
  valid: boolean;
  /** Where a drop in the timeline would go, in screen coordinates. */
  marker: Rect | null;
  count: number;
}

/** The drag preview; null when not dragging. */
export const dragView = signal<DragView | null>(null);
/** Ids being dragged, for dimming the originals. Changes only at start and end. */
export const draggingIds = signal<ReadonlySet<string>>(new Set());

interface Session {
  pointerId: number;
  start: Point;
  pointer: Point;
  anchor: string;
  /** Where the anchor was grabbed, as a fraction of its size. */
  grab: { fx: number; fy: number };
  /** What's dragged, a divider's cards with it: set once the press has become a drag. */
  ids: string[] | null;
  /** The cards among it that can go in the scratch area: those picked out, not those that only came with a divider. */
  loose: string[];
  drop: (() => void) | null;
  raf: number;
  /** When the pointer reached the timeline's scroll edge, if it's there now. */
  edgeSince: number | null;
}

let session: Session | null = null;
let suppressClick = false;

/** Call from a card's or divider's pointerdown; a drag starts if the pointer then moves. */
export function armDrag(e: PointerEvent, anchor: string, el: HTMLElement) {
  if (e.button !== 0 || session) return;
  const r = el.getBoundingClientRect();
  const isCard = anchor in board.value.cards;
  session = {
    pointerId: e.pointerId,
    start: { x: e.clientX, y: e.clientY },
    pointer: { x: e.clientX, y: e.clientY },
    anchor,
    grab: isCard ? { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height } : { fx: 0.2, fy: 0.5 },
    ids: null,
    loose: [],
    drop: null,
    raf: 0,
    edgeSince: null,
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", cancel);
}

function onMove(e: PointerEvent) {
  const s = session;
  if (!s || e.pointerId !== s.pointerId) return;
  s.pointer = { x: e.clientX, y: e.clientY };
  if (!s.ids && Math.hypot(s.pointer.x - s.start.x, s.pointer.y - s.start.y) >= THRESHOLD) begin(s);
}

function begin(s: Session) {
  // Shift+press on a selected item took it out of the selection; dragging
  // it means moving it with the rest, so it goes back in.
  if (!selection.value.has(s.anchor)) selection.value = new Set([...selection.value, s.anchor]);
  const b = board.value;
  s.ids = orderedDragIds(b, withSections(b, selection.value));
  s.loose = s.ids.filter((id) => selection.value.has(id) && id in b.cards);
  draggingIds.value = new Set(s.ids);
  document.body.classList.add("dragging");
  window.addEventListener("keydown", onKey, true);
  // Every frame: follow the pointer, the camera and any auto-scrolling.
  const tick = () => {
    if (session !== s) return;
    autoScroll(s);
    update(s);
    s.raf = requestAnimationFrame(tick);
  };
  tick();
}

function onUp(e: PointerEvent) {
  const s = session;
  if (!s || e.pointerId !== s.pointerId) return;
  if (!s.ids) return finish();
  s.pointer = { x: e.clientX, y: e.clientY };
  update(s);
  const drop = s.drop;
  finish();
  suppressClick = true;
  drop?.();
}

function cancel() {
  if (session?.ids) suppressClick = true;
  finish();
}

function onKey(e: KeyboardEvent) {
  if (e.key !== "Escape") return;
  e.preventDefault();
  e.stopImmediatePropagation(); // don't also clear the selection
  cancel();
}

function finish() {
  const s = session;
  session = null;
  if (!s) return;
  cancelAnimationFrame(s.raf);
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", cancel);
  window.removeEventListener("keydown", onKey, true);
  document.body.classList.remove("dragging");
  dragView.value = null;
  draggingIds.value = new Set();
}

/** Work out what a drop here would do, and draw the preview for it. */
function update(s: Session) {
  const b = board.value;
  const ids = s.ids!;
  const p = s.pointer;
  if (!ids.every((id) => idTaken(b, id))) {
    s.drop = null;
    return cancel();
  }
  const viewport = document.querySelector(".scratch .viewport");
  const timeline = document.querySelector<HTMLElement>(".pane.timeline");

  if (s.loose.length && isOver(viewport, p)) {
    const r = viewport!.getBoundingClientRect();
    const cam = camera.value;
    const w = toWorld({ x: p.x - r.left, y: p.y - r.top }, cam);
    const grab = s.anchor in b.cards ? s.grab : { fx: 0.5, fy: 0.5 };
    const at = { x: w.x - grab.fx * SCRATCH_CARD.w, y: w.y - grab.fy * SCRATCH_CARD.h };
    const layout = scratchDropLayout(b, s.loose, s.anchor, at);
    const ghost: GhostItem[] = Object.entries(layout).map(([id, q]) => ({
      id,
      kind: "card",
      variant: "scratch",
      x: r.left + cam.pan.x + q.x * cam.zoom,
      y: r.top + cam.pan.y + q.y * cam.zoom,
      w: SCRATCH_CARD.w,
      h: SCRATCH_CARD.h,
      scale: cam.zoom,
    }));
    const onTop = (g: GhostItem) => (g.id === s.anchor ? 1 : 0);
    ghost.sort((g1, g2) => onTop(g1) - onTop(g2)); // grabbed card drawn last, on top
    dragView.value = { ghost, valid: true, marker: null, count: ghost.length };
    s.drop = () => change((bb) => moveToScratch(bb, layout));
    return;
  }

  if (timeline && isOver(timeline, p)) {
    const { index, marker } = insertionAt(p, ids.some((id) => !(id in b.cards)));
    dragView.value = { ghost: stack(s, ids), valid: true, marker, count: ids.length };
    s.drop = () => change((bb) => moveToTimeline(bb, ids, index));
    return;
  }

  dragView.value = { ghost: stack(s, ids), valid: false, marker: null, count: ids.length };
  s.drop = null;
}

/** Where in the timeline a drop at this point (in the window) would land, and where to draw the marker. `sections`: there's a divider in what's dropped. */
function insertionAt(p: Point, sections = false) {
  const timeline = document.querySelector(".pane.timeline")!;
  const flow = timeline.querySelector(".flow")!.getBoundingClientRect();
  const items = [...timeline.querySelectorAll(".flow > .slot, .flow > .divider")].map((el) => ({
    rect: el.getBoundingClientRect(),
    divider: el.classList.contains("divider"),
  }));
  return (sections ? sectionInsertion : timelineInsertion)(items, p, flow);
}

/** The timeline position at a point in the window, as a drop there would choose. */
export const timelineIndexAt = (p: Point) => insertionAt(p).index;

/** The preview over the timeline (or nowhere): a small stack under the pointer. */
function stack(s: Session, ids: string[]): GhostItem[] {
  const b = board.value;
  const order = [s.anchor, ...ids.filter((id) => id !== s.anchor)].slice(0, STACK_MAX);
  // Cards as big as the timeline draws them; dividers, like their names there, at one size.
  const look = (id: string) => (id in b.cards ? { size: TIMELINE_CARD, scale: timelineZoom.value } : { size: DIVIDER_GHOST, scale: 1 });
  const anchor = look(s.anchor);
  const x0 = s.pointer.x - s.grab.fx * anchor.size.w * anchor.scale;
  const y0 = s.pointer.y - s.grab.fy * anchor.size.h * anchor.scale;
  return order
    .map((id, k): GhostItem => {
      const { size, scale } = look(id);
      return { id, kind: id in b.cards ? "card" : "divider", variant: "timeline", x: x0 + k * STACK_STEP, y: y0 + k * STACK_STEP, ...size, scale };
    })
    .reverse();
}

function autoScroll(s: Session) {
  const tl = document.querySelector<HTMLElement>(".pane.timeline");
  if (!tl) return;
  const r = tl.getBoundingClientRect();
  const p = s.pointer;
  const inX = p.x >= r.left && p.x <= r.right;
  const up = inX && p.y >= r.top && p.y < r.top + EDGE ? (r.top + EDGE - p.y) / EDGE : 0;
  const down = inX && p.y <= r.bottom && p.y > r.bottom - EDGE ? (p.y - (r.bottom - EDGE)) / EDGE : 0;
  if (!up && !down) {
    s.edgeSince = null;
    return;
  }
  s.edgeSince ??= performance.now();
  if (performance.now() - s.edgeSince < EDGE_DWELL_MS) return;
  tl.scrollTop += (down - up) * MAX_SCROLL;
}

if (typeof window !== "undefined") {
  // A drag released over the card it started on would otherwise count as a
  // click on it (and start editing).
  window.addEventListener(
    "click",
    (e) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  window.addEventListener("pointerdown", () => (suppressClick = false), true);
}
