// The board as it is saved to disk. See SCOPE.md, "File format".

export type CardId = string;

export const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const;
export type ColorName = (typeof COLORS)[number];

export interface Card {
  /** What's written on it, line breaks and all. */
  text: string;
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

// The layout sizes below reach styles.css as CSS variables (see main.tsx).

/** Size of a card in the scratch area at 100% zoom. */
export const SCRATCH_CARD = { w: 200, h: 132 };

/** Size of a card in the timeline. */
export const TIMELINE_CARD = { w: 176, h: 112 };

/** Space between cards in the timeline. */
export const TIMELINE_GAP = 10;

/** What an empty board title, or a card with nothing written on it, shows as. */
export const UNTITLED = "Untitled";

/** What an act break with no name shows as. */
export const UNTITLED_SECTION = "Untitled section";

/** An act break's name as shown: one that's only spaces would be a blank, hard to find and click. */
export const sectionName = (label: string) => (label.trim() ? label : UNTITLED_SECTION);

/** Scene number (1..N) of each card in the timeline, counting straight through the acts. */
export function sceneNumbers(timeline: TimelineItem[]): Map<CardId, number> {
  const numbers = new Map<CardId, number>();
  for (const item of timeline) if (item.type === "card") numbers.set(item.id, numbers.size + 1);
  return numbers;
}
