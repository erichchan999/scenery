// What's in a project, for the start screen's list: in a few words, and
// enough of it to draw it small.

import { parseBoardFile } from "./fileFormat";
import { paginate } from "./paginate";
import { draftOf } from "./drafts";
import { atLeft, isBlank, printed, type ElementType, type Script } from "./script";
import type { Board, Card, ColorName } from "./model";
import { count } from "./words";

/** A card in small: its colour, and how full of writing it is, from 0 to 1. */
export interface PreviewCard {
  color: ColorName | null;
  ink: number;
}

/** The start of a project, to draw a small picture of it from. */
export interface Preview {
  /** The first cards in the timeline, in rows: a divider starts a new one. With none there, the scratch area's. */
  rows: PreviewCard[][];
  /** The first lines of the script, as printed. */
  script: { type: ElementType; text: string }[];
}

/** The most that goes into one, a little more than there's room to draw: every project in the list has one. */
const MOST_CARDS = 40;
const MOST_LINES = 16;
/** Characters, in all those lines. */
const MOST_TEXT = 1000;
/** As many characters as fill a card. */
const FULL_CARD = 120;

/**
 * "17 cards · 34 pages · 3 drafts": only the parts with something in them
 * (the pages of the draft it was left on); "Empty" if neither has.
 */
function projectSummary(b: Board, script: Script): string {
  const parts: string[] = [];
  const cards = Object.keys(b.cards).length;
  if (cards) parts.push(count(cards, "card"));
  const pages = paginate(script).length;
  if (pages) parts.push(count(pages, "page"));
  if (b.drafts.length > 1) parts.push(count(b.drafts.length, "draft"));
  return parts.length ? parts.join(" · ") : "Empty";
}

const small = (c: Card): PreviewCard => ({ color: c.color, ink: Math.min(1, c.text.trim().length / FULL_CARD) });

function cardRows(b: Board): PreviewCard[][] {
  const rows: PreviewCard[][] = [[]];
  let room = MOST_CARDS;
  for (const item of b.timeline) {
    if (item.type === "divider") rows.push([]);
    else if (room-- > 0) rows[rows.length - 1].push(small(b.cards[item.id]));
  }
  if (room === MOST_CARDS) rows[0] = Object.keys(b.scratch).slice(0, room).map((id) => small(b.cards[id]));
  return rows.filter((r) => r.length > 0);
}

function firstLines(script: Script): Preview["script"] {
  const left = atLeft(script);
  const lines: Preview["script"] = [];
  let room = MOST_TEXT;
  for (const [i, line] of script.entries()) {
    if (lines.length === MOST_LINES || room <= 0) break;
    if (isBlank(line)) continue;
    const text = printed(line).text.trim().slice(0, room);
    lines.push({ type: left.has(i) ? "action" : line.type, text });
    room -= text.length;
  }
  return lines;
}

/** What a project file's text has in it, in words and to draw; "" and nothing if it can't be read. */
export function overview(text: string): { summary: string; preview: Preview } {
  try {
    const { board, view } = parseBoardFile(text);
    const { script } = draftOf(board, view.draft);
    return { summary: projectSummary(board, script), preview: { rows: cardRows(board), script: firstLines(script) } };
  } catch {
    return { summary: "", preview: { rows: [], script: [] } };
  }
}
