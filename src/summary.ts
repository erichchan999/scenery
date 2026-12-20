// What's in a project, in a few words, for the start screen's list.

import { parseBoardFile } from "./fileFormat";
import { paginate } from "./paginate";
import { draftOf } from "./drafts";
import type { Board } from "./model";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "17 cards · 34 pages · 3 drafts": only the parts with something in them
 * (the pages of the draft it was left on); "Empty" if neither has.
 */
export function projectSummary(b: Board, draft: string | null = null): string {
  const parts: string[] = [];
  const cards = Object.keys(b.cards).length;
  if (cards) parts.push(count(cards, "card", "cards"));
  const pages = paginate(draftOf(b, draft).script).length;
  if (pages) parts.push(count(pages, "page", "pages"));
  if (b.drafts.length > 1) parts.push(count(b.drafts.length, "draft", "drafts"));
  return parts.length ? parts.join(" · ") : "Empty";
}

/** The summary of a project file's text; "" if it can't be read. */
export function summaryOf(text: string): string {
  try {
    const { board, view } = parseBoardFile(text);
    return projectSummary(board, view.draft);
  } catch {
    return "";
  }
}
