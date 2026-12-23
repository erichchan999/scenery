import { TIMELINE_GAP as GAP, type Point } from "./model";
import type { Rect } from "./geometry";

/** A box on screen, as getBoundingClientRect gives it. */
export interface ScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A timeline item as laid out on screen. */
export interface FlowItem {
  rect: ScreenBox;
  divider: boolean;
}

const line = (flow: ScreenBox, y: number): Rect => ({ x: flow.left, y: y - 1.5, w: flow.width, h: 3 });

/**
 * Where a divider dropped at `p`, its cards with it, lands in the timeline:
 * before whichever divider starts nearest, or at the end, and never between
 * the cards of another. As `timelineInsertion` gives it.
 */
export function sectionInsertion(items: FlowItem[], p: Point, flow: ScreenBox): { index: number; marker: Rect } {
  const end = Math.max(flow.top, ...items.map((it) => it.rect.top + it.rect.height));
  const places = items.flatMap((it, index) => (it.divider ? [{ index, y: it.rect.top - GAP / 2 }] : []));
  places.push({ index: items.length, y: end + GAP / 2 });
  const { index, y } = places.reduce((best, x) => (Math.abs(x.y - p.y) < Math.abs(best.y - p.y) ? x : best));
  return { index, marker: line(flow, y) };
}

/**
 * Where a drop at `p` lands in the timeline: before item `index`
 * (items.length means at the end), and where to draw the marker.
 * Items are in story order. Each divider is a row of its own; cards
 * that share a top edge share a row.
 */
export function timelineInsertion(items: FlowItem[], p: Point, flow: ScreenBox): { index: number; marker: Rect } {
  const bar = (x: number, r: ScreenBox): Rect => ({ x: x - 1.5, y: r.top, w: 3, h: r.height });
  const right = (r: ScreenBox) => r.left + r.width;
  const bottom = (r: ScreenBox) => r.top + r.height;

  if (items.length === 0) return { index: 0, marker: bar(flow.left, { ...flow, height: 40 }) };

  const rows: { bottom: number; top: number; items: number[]; divider: boolean }[] = [];
  items.forEach((it, i) => {
    const last = rows[rows.length - 1];
    if (!it.divider && last && !last.divider && Math.abs(it.rect.top - last.top) < 2) {
      last.items.push(i);
      last.bottom = Math.max(last.bottom, bottom(it.rect));
    } else {
      rows.push({ top: it.rect.top, bottom: bottom(it.rect), items: [i], divider: it.divider });
    }
  });

  // After item i: a bar right of it if it's a card, else a line under it.
  const after = (i: number): Rect => {
    const r = items[i].rect;
    return items[i].divider ? line(flow, bottom(r) + GAP / 2) : bar(right(r) + GAP / 2, r);
  };

  const row = rows.find((r) => p.y <= r.bottom + GAP / 2);
  if (!row) return { index: items.length, marker: after(items.length - 1) };

  if (row.divider) {
    const i = row.items[0];
    const r = items[i].rect;
    if (p.y < r.top + r.height / 2) {
      // Before the divider: the end of the previous section.
      return { index: i, marker: i > 0 && !items[i - 1].divider ? after(i - 1) : line(flow, r.top - GAP / 2) };
    }
    const next = items[i + 1];
    return { index: i + 1, marker: next && !next.divider ? bar(next.rect.left - GAP / 2, next.rect) : after(i) };
  }

  const hit = row.items.find((i) => p.x < items[i].rect.left + items[i].rect.width / 2);
  if (hit !== undefined) return { index: hit, marker: bar(items[hit].rect.left - GAP / 2, items[hit].rect) };
  const last = row.items[row.items.length - 1];
  return { index: last + 1, marker: after(last) };
}
