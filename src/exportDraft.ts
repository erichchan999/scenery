// A draft exported by itself (the drafts menu → Export… → Scenery): a
// project file with that draft in it and nothing else, to send out to be
// read, say, or to begin something new from. importDraft.ts brings one back
// in. See SCOPE.md, "Print and export".

import type { Board, Draft } from "./model";
import { writersOf } from "./drafts";
import { DEFAULT_VIEW, emptyBoard, serialize } from "./fileFormat";

/**
 * The file: draft `d` as it is (its title page, its notes and comments, and
 * whether it's locked), the people who wrote on it, and the project's title,
 * since that's the title on its title page. Not the cards, which aren't any
 * one draft's. It opens on the Script tab.
 */
export function draftFile(b: Board, d: Draft): string {
  const wrote = writersOf([d]);
  const people = Object.fromEntries(Object.entries(b.people).filter(([id]) => wrote.has(id)));
  return serialize({ ...emptyBoard(b.title), drafts: [d], people }, { ...DEFAULT_VIEW, tab: "script", draft: d.id });
}

/** What the file's called, before its extension: "Heist - Draft 2", so that it isn't taken for the project's own. */
export const draftFileTitle = (b: Pick<Board, "title">, d: Pick<Draft, "name">) => `${b.title} - ${d.name}`;
