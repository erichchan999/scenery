// The board as it is saved to disk. See SCOPE.md, "File format".

export type CardId = string;

export const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const;
export type ColorName = (typeof COLORS)[number];

export interface Card {
  heading: string;
  summary: string;
  color: ColorName | null;
}

export type TimelineItem =
  | { type: "card"; id: CardId }
  | { type: "divider"; id: string; label: string };

export interface Point {
  x: number;
  y: number;
}

export interface Board {
  title: string;
  cards: Record<CardId, Card>;
  /** Story order: scenes and act dividers. */
  timeline: TimelineItem[];
  /** Cards loose in the scratch area, by top-left corner in world units. */
  scratch: Record<CardId, Point>;
}

/** Size of a card in the scratch area at 100% zoom; must match styles.css. */
export const SCRATCH_CARD = { w: 200, h: 132 };

/** Size of a card in the timeline; must match styles.css. */
export const TIMELINE_CARD = { w: 176, h: 112 };

/** Scene number (1..N) of each card in the timeline, counting straight through the acts. */
export function sceneNumbers(timeline: TimelineItem[]): Map<CardId, number> {
  const numbers = new Map<CardId, number>();
  for (const item of timeline) if (item.type === "card") numbers.set(item.id, numbers.size + 1);
  return numbers;
}
