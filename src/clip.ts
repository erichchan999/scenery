// Copy and paste: what goes on the clipboard, and putting it back on a board.
//
// Copies carry two formats: our own (cards with colour and layout, for
// pasting into this or another board) and plain text (for pasting into
// anything else). Plain text pasted onto a board becomes cards too.

import { COLORS, SCRATCH_CARD, type Board, type Card, type ColorName, type Point, type TimelineItem } from "./model";
import { CASCADE_STEP, orderedDragIds } from "./ops";

/** Clipboard type for our own format. */
export const CLIP_TYPE = "application/x-scene-cards";
const CLIP_FORMAT = "scene-cards-clip";

export type ClipItem =
  /** `at`: where it sat in the scratch area, if it came from there. */
  | { type: "card"; card: Card; at?: Point }
  | { type: "divider"; label: string };

type NewId = (kind: "card" | "divider") => string;

/** The selected cards and act breaks, in story order (as a drag would place them). */
export function copyItems(b: Board, ids: Iterable<string>): ClipItem[] {
  return orderedDragIds(b, ids).flatMap((id): ClipItem[] => {
    if (id in b.cards) return [b.scratch[id] ? { type: "card", card: b.cards[id], at: b.scratch[id] } : { type: "card", card: b.cards[id] }];
    const item = b.timeline.find((i) => i.id === id);
    return item?.type === "divider" ? [{ type: "divider", label: item.label }] : [];
  });
}

export const serializeClip = (items: ClipItem[]) => JSON.stringify({ format: CLIP_FORMAT, version: 1, items });

/** Our own clipboard format back into items; null if it isn't ours or is damaged. */
export function parseClip(text: string): ClipItem[] | null {
  if (!text) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const d = data as { format?: unknown; items?: unknown };
  if (d?.format !== CLIP_FORMAT || !Array.isArray(d.items)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  return d.items.flatMap((raw): ClipItem[] => {
    const i = raw as { type?: unknown; card?: Record<string, unknown>; at?: { x?: unknown; y?: unknown }; label?: unknown };
    if (i?.type === "divider") return [{ type: "divider", label: str(i.label) }];
    if (i?.type !== "card" || typeof i.card !== "object" || !i.card) return [];
    const color = COLORS.includes(i.card.color as ColorName) ? (i.card.color as ColorName) : null;
    const card: Card = { heading: str(i.card.heading), summary: str(i.card.summary), color };
    return [i.at && num(i.at.x) && num(i.at.y) ? { type: "card", card, at: { x: i.at.x as number, y: i.at.y as number } } : { type: "card", card }];
  });
}

/**
 * Plain text: one paragraph per card (heading line, then summary), act
 * breaks as "# Act II". Readable anywhere, and pastes back as the same cards.
 */
export function clipToText(items: ClipItem[]): string {
  const blocks = items.map((i) => (i.type === "divider" ? `# ${i.label}` : [i.card.heading || "Untitled", i.card.summary].filter(Boolean).join("\n")));
  return blocks.join("\n\n") + "\n";
}

export function textToClip(text: string): ClipItem[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block): ClipItem => {
      const [first, ...rest] = block.split("\n").map((line) => line.trim());
      if (rest.length === 0 && /^#+\s+\S/.test(first)) return { type: "divider", label: first.replace(/^#+\s+/, "") };
      return { type: "card", card: { heading: first, summary: rest.filter(Boolean).join("\n"), color: null } };
    });
}

/** A fresh id for each pasted item, distinct from each other as well as the board. */
function idMaker(newId: NewId) {
  const used = new Set<string>();
  return (kind: "card" | "divider") => {
    let id = newId(kind);
    while (used.has(id)) id = newId(kind);
    used.add(id);
    return id;
  };
}

/** Paste as one block into the timeline before `index`. Scratch cards come in too. */
export function pasteIntoTimeline(b: Board, items: ClipItem[], index: number, newId: NewId) {
  const makeId = idMaker(newId);
  const cards = { ...b.cards };
  const created: string[] = [];
  const block = items.map((item): TimelineItem => {
    const id = makeId(item.type);
    created.push(id);
    if (item.type === "divider") return { type: "divider", id, label: item.label };
    cards[id] = { ...item.card };
    return { type: "card", id };
  });
  const at = Math.max(0, Math.min(index, b.timeline.length));
  const timeline = [...b.timeline.slice(0, at), ...block, ...b.timeline.slice(at)];
  return { board: { ...b, cards, timeline }, created };
}

/**
 * Paste the cards into the scratch area (act breaks can't go there).
 * With `at`, the first card is centred there; without, scratch cards land
 * just below and right of where they were copied from. Copied scratch cards
 * keep their arrangement; others fan out. Never exactly on top of a card
 * already there, so pasting twice shows two copies.
 */
export function pasteIntoScratch(b: Board, items: ClipItem[], at: Point | null, newId: NewId) {
  const cards = items.filter((i): i is Extract<ClipItem, { type: "card" }> => i.type === "card");
  if (cards.length === 0) return { board: b, created: [] as string[] };

  // Arrangement relative to the first card.
  const fanned = cards.filter((c) => !c.at);
  const placed = cards.filter((c) => c.at);
  const rel = new Map<(typeof cards)[number], Point>();
  fanned.forEach((c, k) => rel.set(c, { x: k * CASCADE_STEP, y: k * CASCADE_STEP }));
  if (placed.length) {
    const ref = placed[0].at!;
    const start = fanned.length * CASCADE_STEP;
    for (const c of placed) rel.set(c, { x: start + c.at!.x - ref.x, y: start + c.at!.y - ref.y });
  }

  let shift: Point;
  if (at) {
    const first = rel.get(cards[0])!;
    shift = { x: at.x - SCRATCH_CARD.w / 2 - first.x, y: at.y - SCRATCH_CARD.h / 2 - first.y };
  } else if (placed.length) {
    const r = rel.get(placed[0])!;
    shift = { x: placed[0].at!.x + CASCADE_STEP - r.x, y: placed[0].at!.y + CASCADE_STEP - r.y };
  } else {
    shift = { x: 0, y: 0 };
  }

  const existing = Object.values(b.scratch);
  const lands = (s: Point) => cards.map((c) => ({ x: Math.round(rel.get(c)!.x + s.x), y: Math.round(rel.get(c)!.y + s.y) }));
  const clashes = (ps: Point[]) => ps.some((p) => existing.some((q) => Math.abs(p.x - q.x) < 2 && Math.abs(p.y - q.y) < 2));
  let positions = lands(shift);
  for (let n = 0; n < 100 && clashes(positions); n++) {
    shift = { x: shift.x + CASCADE_STEP, y: shift.y + CASCADE_STEP };
    positions = lands(shift);
  }

  const makeId = idMaker(newId);
  const next = { ...b.cards };
  const scratch = { ...b.scratch };
  const created = cards.map((c, k) => {
    const id = makeId("card");
    next[id] = { ...c.card };
    scratch[id] = positions[k];
    return id;
  });
  return { board: { ...b, cards: next, scratch }, created };
}
