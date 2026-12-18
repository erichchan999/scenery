// What's in a project, in a few words, for the start screen's list.

import { parseBoardFile } from "./fileFormat";
import { paginate } from "./paginate";
import type { Board } from "./model";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "17 cards · 34 pages": only the parts with something in them; "Empty" if neither has. */
export function projectSummary(b: Board): string {
  const parts: string[] = [];
  const cards = Object.keys(b.cards).length;
  if (cards) parts.push(count(cards, "card", "cards"));
  const pages = paginate(b.script).length;
  if (pages) parts.push(count(pages, "page", "pages"));
  return parts.length ? parts.join(" · ") : "Empty";
}

/** The summary of a project file's text; "" if it can't be read. */
export function summaryOf(text: string): string {
  try {
    return projectSummary(parseBoardFile(text).board);
  } catch {
    return "";
  }
}
