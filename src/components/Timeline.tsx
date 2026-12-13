import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, clearSelection, editChange, editing, newActBreak, newTimelineCard, selectOnly, selection, startEditing, stopEditing, toggleSelected } from "../store";
import { sceneNumbers, type Point } from "../model";
import { Marquee, boxRect, isBox, type Box } from "./Marquee";
import { renameDivider } from "../ops";
import { armDrag, draggingIds, timelineIndexAt } from "../drag";
import { CardView, composing } from "./CardView";
import { releaseButtonFocus } from "../pointer";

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
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    return { x: clamp(p.x - r.left + el.scrollLeft, limit.x), y: clamp(p.y - r.top + el.scrollTop, limit.y) };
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

  return { box, onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish };
}

export function Timeline() {
  const { cards, timeline } = board.value;
  const numbers = sceneNumbers(timeline);
  const ref = useRef<HTMLElement>(null);
  const { box, ...boxHandlers } = useBoxSelect(ref);

  // Double-clicking empty space starts a new scene right there, ready to type.
  const onDblClick = (e: MouseEvent) => {
    if (!e.shiftKey && emptyAt(e)) newTimelineCard(timelineIndexAt({ x: e.clientX, y: e.clientY }));
  };

  return (
    <section ref={ref} class="pane timeline" aria-label="Timeline" {...boxHandlers} onDblClick={onDblClick}>
      <div class="pane-head">
        <div class="pane-label">Timeline</div>
        <div class="pane-actions">
          <button type="button" title="New section before the selected scene, or at the end" onClick={() => newActBreak()}>
            Add Section
          </button>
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
      {timeline.length === 0 && <p class="flow-empty">Double-click here to add a scene, or drag cards up from the scratch area.</p>}
      <Marquee box={box} />
    </section>
  );
}

function ActBreak({ id, label }: { id: string; label: string }) {
  const target = editing.value?.id === id ? editing.value : null;
  const selected = selection.value.has(id);
  const wasOnlySelection = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  // Focus before the next keystroke arrives (see CardEditor).
  useLayoutEffect(() => {
    if (!target || !input.current) return;
    input.current.focus();
    if (target.selectAll) input.current.select();
  }, [target?.id]);

  const dragged = draggingIds.value.has(id);
  return (
    <div
      class={`act${selected ? " selected" : ""}${dragged ? " dragged" : ""}`}
      data-divider-id={id}
      onPointerDown={(e) => {
        if (e.button !== 0 || target) return;
        wasOnlySelection.current = selection.value.size === 1 && selected;
        if (e.shiftKey) toggleSelected(id);
        else if (!selected) selectOnly(id);
        armDrag(e, id, e.currentTarget as HTMLElement);
      }}
      onClick={(e) => {
        if (e.shiftKey || target) return;
        if (wasOnlySelection.current) startEditing({ id, field: "label" });
        else selectOnly(id);
      }}
      onDblClick={() => !target && startEditing({ id, field: "label" })}
    >
      {target ? (
        <input
          ref={input}
          class="act-input"
          value={label}
          aria-label="Section name"
          size={Math.max(8, label.length + 1)}
          onInput={(e) => editChange((b) => renameDivider(b, id, e.currentTarget.value))}
          onKeyDown={(e) => {
            if (composing(e)) return;
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              stopEditing();
            }
          }}
          onBlur={() => editing.value?.id === id && stopEditing()}
        />
      ) : (
        <span class="act-label">{label || "Untitled section"}</span>
      )}
    </div>
  );
}
