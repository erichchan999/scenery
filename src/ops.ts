// Pure board edits. Each returns a new Board, or the same object when
// nothing changed (so history can skip no-ops).

import type { Board, Card, CardId, ColorName, Point } from "./model";
import { clamp } from "./geometry";

const BLANK_CARD: Card = { text: "", color: null };

export type NewId = (kind: "card" | "divider") => string;

/**
 * Wrap a maker of fresh ids (fresh for the board as it was) so the ids it
 * gives out in one operation are also distinct from each other.
 */
export function uniqueIds(newId: NewId): NewId {
  const used = new Set<string>();
  return (kind) => {
    let id = newId(kind);
    while (used.has(id)) id = newId(kind);
    used.add(id);
    return id;
  };
}

/** How far a duplicated scratch card sits from its original. */
export const DUPLICATE_OFFSET = 24;

/** A timeline position, kept between the start and the end. */
export const clampIndex = (b: Board, index: number) => clamp(index, 0, b.timeline.length);

export function addScratchCard(b: Board, id: CardId, at: Point, card: Card = BLANK_CARD): Board {
  return { ...b, cards: { ...b.cards, [id]: card }, scratch: { ...b.scratch, [id]: at } };
}

export function addTimelineCard(b: Board, id: CardId, index: number, card: Card = BLANK_CARD): Board {
  const timeline = b.timeline.slice();
  timeline.splice(clampIndex(b, index), 0, { type: "card", id });
  return { ...b, cards: { ...b.cards, [id]: card }, timeline };
}

export function addDivider(b: Board, id: string, index: number, label: string): Board {
  const timeline = b.timeline.slice();
  timeline.splice(clampIndex(b, index), 0, { type: "divider", id, label });
  return { ...b, timeline };
}

export function updateCard(b: Board, id: CardId, patch: Partial<Card>): Board {
  const card = b.cards[id];
  if (!card) return b;
  const next = { ...card, ...patch };
  if (next.text === card.text && next.color === card.color) return b;
  return { ...b, cards: { ...b.cards, [id]: next } };
}

export function renameDivider(b: Board, id: string, label: string): Board {
  let changed = false;
  const timeline = b.timeline.map((item) => {
    if (item.type !== "divider" || item.id !== id || item.label === label) return item;
    changed = true;
    return { ...item, label };
  });
  return changed ? { ...b, timeline } : b;
}

/** Colour every card among `ids`; other ids (dividers) are ignored. */
export function setColor(b: Board, ids: Iterable<string>, color: ColorName | null): Board {
  let cards: Board["cards"] | null = null;
  for (const id of ids) {
    const card = b.cards[id];
    if (!card || card.color === color) continue;
    cards ??= { ...b.cards };
    cards[id] = { ...card, color };
  }
  return cards ? { ...b, cards } : b;
}

/** Delete cards (wherever they are) and dividers. */
export function removeItems(b: Board, ids: Iterable<string>): Board {
  const gone = new Set(ids);
  const timeline = b.timeline.filter((item) => !gone.has(item.id));
  const cardIds = Object.keys(b.cards).filter((id) => gone.has(id));
  if (cardIds.length === 0 && timeline.length === b.timeline.length) return b;
  const cards = { ...b.cards };
  const scratch = { ...b.scratch };
  for (const id of cardIds) {
    delete cards[id];
    delete scratch[id];
  }
  return { ...b, cards, timeline, scratch };
}

/**
 * Copy cards and dividers. A timeline copy goes right after its original;
 * a scratch copy sits a little down and right of it.
 */
export function duplicateItems(b: Board, ids: Iterable<string>, freshId: NewId) {
  const newId = uniqueIds(freshId);
  const wanted = new Set(ids);
  const created: string[] = [];
  const cards = { ...b.cards };
  const timeline: Board["timeline"] = [];
  for (const item of b.timeline) {
    timeline.push(item);
    if (!wanted.has(item.id)) continue;
    if (item.type === "card") {
      const id = newId("card");
      cards[id] = { ...b.cards[item.id] };
      timeline.push({ type: "card", id });
      created.push(id);
    } else {
      const id = newId("divider");
      timeline.push({ ...item, id });
      created.push(id);
    }
  }
  const scratch = { ...b.scratch };
  for (const [from, p] of Object.entries(b.scratch)) {
    if (!wanted.has(from)) continue;
    const id = newId("card");
    cards[id] = { ...b.cards[from] };
    scratch[id] = { x: p.x + DUPLICATE_OFFSET, y: p.y + DUPLICATE_OFFSET };
    created.push(id);
  }
  return { board: created.length ? { ...b, cards, timeline, scratch } : b, created };
}

// ---------- Moving ----------

/** Spacing of cards fanned out when several land in the scratch area together. */
export const CASCADE_STEP = 24;

/**
 * The order a dragged group lands in: timeline items in story order, then
 * scratch cards in reading order (top to bottom, left to right).
 */
export function orderedDragIds(b: Board, ids: Iterable<string>): string[] {
  const wanted = new Set(ids);
  const fromTimeline = b.timeline.filter((item) => wanted.has(item.id)).map((item) => item.id);
  const fromScratch = Object.entries(b.scratch)
    .filter(([id]) => wanted.has(id))
    .sort(([, p], [, q]) => p.y - q.y || p.x - q.x)
    .map(([id]) => id);
  return [...fromTimeline, ...fromScratch];
}

/** These, and with each divider the cards it starts: all those after it, up to the next divider. */
export function withSections(b: Board, ids: Iterable<string>): Set<string> {
  const out = new Set(ids);
  let inIt = false;
  for (const item of b.timeline) {
    if (item.type === "divider") inIt = out.has(item.id);
    else if (inIt) out.add(item.id);
  }
  return out;
}

/**
 * Move items into the timeline as one block, before what is now at `index`
 * (timeline.length = at the end). Cards may come from the scratch area.
 */
export function moveToTimeline(b: Board, ids: string[], index: number): Board {
  const moving = new Set(ids);
  const byId = new Map(b.timeline.map((item) => [item.id, item]));
  const block = ids.flatMap((id): Board["timeline"] => {
    const existing = byId.get(id);
    if (existing) return [existing];
    return id in b.cards ? [{ type: "card", id }] : [];
  });
  if (block.length === 0) return b;
  const kept = b.timeline.filter((item) => !moving.has(item.id));
  const before = b.timeline.slice(0, clampIndex(b, index)).filter((item) => !moving.has(item.id)).length;
  const timeline = [...kept.slice(0, before), ...block, ...kept.slice(before)];
  const fromScratch = block.filter((item) => item.id in b.scratch);
  const sameOrder = timeline.length === b.timeline.length && timeline.every((item, i) => item === b.timeline[i]);
  if (fromScratch.length === 0 && sameOrder) return b;
  const scratch = { ...b.scratch };
  for (const item of fromScratch) delete scratch[item.id];
  return { ...b, timeline, scratch };
}

/**
 * Put cards in the scratch area at these positions, taking them out of the
 * timeline if they were there. Moved cards come to the front.
 */
export function moveToScratch(b: Board, positions: Record<CardId, Point>): Board {
  const ids = Object.keys(positions).filter((id) => id in b.cards);
  if (ids.length === 0) return b;
  const unchanged = ids.every((id) => b.scratch[id]?.x === positions[id].x && b.scratch[id]?.y === positions[id].y);
  if (unchanged) return b;
  const moving = new Set(ids);
  const timeline = b.timeline.filter((item) => !(item.type === "card" && moving.has(item.id)));
  const scratch: Board["scratch"] = {};
  for (const [id, p] of Object.entries(b.scratch)) if (!moving.has(id)) scratch[id] = p;
  for (const id of ids) scratch[id] = positions[id];
  return { ...b, timeline, scratch };
}

/**
 * Where each dragged card lands when dropped in the scratch area, given
 * where the grabbed card's top-left corner goes. Scratch cards keep their
 * layout relative to each other; cards from the timeline fan out from the
 * grabbed card. Dividers can't go in the scratch area and are left out.
 */
export function scratchDropLayout(b: Board, ids: string[], anchor: string, at: Point): Record<CardId, Point> {
  const cards = ids.filter((id) => id in b.cards);
  const fromScratch = cards.filter((id) => id in b.scratch);
  const fromTimeline = cards.filter((id) => !(id in b.scratch));
  const out: Record<CardId, Point> = {};
  const step = (k: number) => ({ x: at.x + k * CASCADE_STEP, y: at.y + k * CASCADE_STEP });

  if (anchor in b.scratch) {
    const a = b.scratch[anchor];
    for (const id of fromScratch) out[id] = { x: at.x + b.scratch[id].x - a.x, y: at.y + b.scratch[id].y - a.y };
    fromTimeline.forEach((id, k) => (out[id] = step(k + 1)));
  } else {
    const fanned = anchor in b.cards ? [anchor, ...fromTimeline.filter((id) => id !== anchor)] : fromTimeline;
    fanned.forEach((id, k) => (out[id] = step(k)));
    if (fromScratch.length) {
      const lead = b.scratch[fromScratch[0]];
      const base = step(fanned.length);
      for (const id of fromScratch) out[id] = { x: base.x + b.scratch[id].x - lead.x, y: base.y + b.scratch[id].y - lead.y };
    }
  }
  for (const id of Object.keys(out)) out[id] = { x: Math.round(out[id].x), y: Math.round(out[id].y) };
  return out;
}

/** Position of an item in the timeline, or -1. */
export const timelineIndex = (b: Board, id: string) => b.timeline.findIndex((item) => item.id === id);

/** Whether an id is already used by a card or a divider. */
export const idTaken = (b: Board, id: string) => id in b.cards || b.timeline.some((item) => item.id === id);
