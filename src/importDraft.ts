// A project file imported (the drafts menu → Import new draft…): the drafts chosen
// from it come into this project, each as a new draft at the end, its notes
// and comments with it, even one that looks the same as a draft here (a
// copy of this project sent out to be read and sent back comes in beside
// the drafts it was, to compare with and copy from). Nothing here is
// changed. See SCOPE.md, "Importing a draft".

import type { Board, Draft } from "./model";
import { unusedName, withNewIds } from "./drafts";
import { draftFileTitle } from "./exportDraft";
import { fileNameFromTitle } from "./fileFormat";

/** What importing one of a file's drafts brings: a new draft, named `as`, with its notes and comments. */
export interface DraftImport {
  /** The draft's id in the file. */
  id: string;
  /** Its name there. */
  name: string;
  /** Its name here: its own, or with where it's from if a draft here has that name. */
  as: string;
  notes: number;
  comments: number;
}

/**
 * The name a draft coming in gets: its own; or, if a draft here has that,
 * with where it's from ("Draft 1 (Back from Len)"). A draft exported by
 * itself is in a file named after it, so that says both ("Heist - Draft 1").
 */
function newName(t: Draft, title: string, drafts: readonly Pick<Draft, "name">[], from: string): string {
  if (!drafts.some((d) => d.name.trim().toLowerCase() === t.name.trim().toLowerCase())) return t.name;
  const byItself = from.startsWith(fileNameFromTitle(draftFileTitle({ title }, t), ""));
  return unusedName(byItself ? from : `${t.name} (${from})`, drafts);
}

/** What importing each of a file's drafts (`theirs`, from file `from`, named without its extension) would bring, each named as it would be if all of them came in. */
export function planImport(ours: Board, theirs: Board, from: string): DraftImport[] {
  const names: Pick<Draft, "name">[] = ours.drafts.slice();
  return theirs.drafts.map((t) => {
    const as = newName(t, theirs.title, names, from);
    names.push({ name: as });
    return { id: t.id, name: t.name, as, notes: t.notes.length, comments: t.comments.length };
  });
}

/**
 * This project with the drafts `ids` of `theirs` imported, each as a new
 * draft at the end, with ids of its own (for its notes, comments and
 * replies too), and the people who wrote them. Each is named as
 * planImport names it, whichever of them are asked for, so that it comes
 * in as the list of them said. The same board if none is asked for.
 */
export function applyImport(ours: Board, theirs: Board, ids: readonly string[], opts: { newId: (prefix: string) => string; from: string }): Board {
  const names = new Map(planImport(ours, theirs, opts.from).map((p) => [p.id, p.as]));
  const drafts = ours.drafts.slice();
  for (const t of theirs.drafts) {
    if (!ids.includes(t.id)) continue;
    drafts.push({ ...withNewIds(t, opts.newId), name: names.get(t.id)! });
  }
  if (drafts.length === ours.drafts.length) return ours;
  const people = { ...theirs.people, ...ours.people };
  return { ...ours, drafts, people: Object.keys(people).length === Object.keys(ours.people).length ? ours.people : people };
}
