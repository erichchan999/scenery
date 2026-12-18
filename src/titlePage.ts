// The title page as it's laid out on paper, for printing and the exports:
// what goes in the middle, a third of the way down, and what goes at the
// bottom on either side. See SCOPE.md, "Title page".

import { DEFAULT_CREDIT, type TitlePage } from "./model";

/** The page row (of 66, six to the inch) the title is on: a third of the way down. */
export const TITLE_ROW = 22;

/** A field's lines, without blank ones at the start or end. */
export function fieldLines(text: string): string[] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\t/g, "    ").trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines;
}

export interface TitlePageText {
  /** Centred, from TITLE_ROW: the title in capitals, the credit, who wrote it, what it's based on. "" is a blank line. */
  middle: string[];
  /** Bottom left. */
  contact: string[];
  /** Bottom right. */
  draft: string[];
}

export function titlePageText(title: string, t: TitlePage): TitlePageText {
  const middle = [title.trim().toUpperCase()];
  const authors = fieldLines(t.authors);
  if (authors.length) middle.push("", t.credit.trim() || DEFAULT_CREDIT, "", ...authors);
  const source = fieldLines(t.source);
  // Four lines under the names, as the names are under the title.
  if (source.length) middle.push("", "", "", ...source);
  return { middle, contact: fieldLines(t.contact), draft: fieldLines(t.draft) };
}
