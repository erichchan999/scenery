// Import draft…: the drafts of another project file, into this project. The
// file is most often another copy of this project (sent out to be read, and
// sent back with notes and comments on it). A draft this project already
// has, and that wasn't changed there, is the same draft: only what's new on
// it comes in (notes, comments, replies, and those changed there more
// recently than here), on the same text here. Any other draft comes in as a
// new draft, its notes and comments with it. Nothing here is taken out or
// written over. See SCOPE.md, "Importing a draft".

import { TITLE_PAGE_FIELDS, type Board, type Comment, type Draft, type Note, type Reply } from "./model";
import type { ScriptLine } from "./script";
import { reanchor } from "./anchors";
import { hasEditsBeyond, mergeEdits } from "./drafts";
import { sameBody } from "./blocks";

/** What importing one of a file's drafts would do. */
export interface DraftImport {
  /** The draft's id in the file. */
  id: string;
  /** Its name there. */
  name: string;
  /**
   * "same": it's a draft this project has (`into`), unchanged there, and
   * what's new on it comes in. "new": it comes in as a draft of its own,
   * named `as`.
   */
  kind: "same" | "new";
  into: string | null;
  as: string;
  /** What comes in: notes and comments new here, replies new to comments here, notes and comments changed there since. */
  notes: number;
  comments: number;
  replies: number;
  changed: number;
  /** The same as a draft here, and nothing on it this project hasn't already. */
  nothing: boolean;
  /** A draft deleted here since: it comes in again only if it's asked for. */
  deleted: boolean;
}

const sameLines = (a: readonly ScriptLine[], b: readonly ScriptLine[]) => a === b || (a.length === b.length && a.every((l, i) => l.type === b[i].type && l.text === b[i].text && (l.style ?? "") === (b[i].style ?? "")));

/** The same script, title page and all. */
export const sameText = (a: Draft, b: Draft) => sameLines(a.script, b.script) && TITLE_PAGE_FIELDS.every((k) => a.titlePage[k] === b.titlePage[k]);

/**
 * The draft here that `t` is the same as: this draft (the same id, made at
 * the same time: every project's first draft has the same id), if that copy
 * didn't change its text (this one may have since: what's on it is put on
 * the same text here); or else one with exactly the same text. A draft from
 * a file from before drafts says nothing of where it's from: it's the same
 * only if its text is.
 */
export function sameDraft(ours: Board, t: Draft): Draft | null {
  const mine = ours.drafts.find((d) => d.id === t.id && d.made === t.made);
  const known = t.made !== "" || Object.keys(t.edits).length > 0;
  if (mine && ((known && !hasEditsBeyond(t.edits, mine.edits)) || sameText(mine, t))) return mine;
  return ours.drafts.find((d) => d.name === t.name && sameText(d, t)) ?? ours.drafts.find((d) => sameText(d, t)) ?? null;
}

/** A name no draft has yet: `base`, or "base 2", "base 3"... */
function unusedName(base: string, drafts: readonly Draft[]) {
  const taken = new Set(drafts.map((d) => d.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** The name a draft coming in as a new one gets: its own, or, if a draft here has that, with where it's from. */
const newName = (t: Draft, drafts: readonly Draft[], from: string) =>
  drafts.some((d) => d.name.trim().toLowerCase() === t.name.trim().toLowerCase()) ? unusedName(`${t.name} (${from})`, drafts) : t.name;

const withoutDeleted = (c: Comment, deleted: ReadonlySet<string>): Comment =>
  c.replies.some((r) => deleted.has(r.id)) ? { ...c, replies: c.replies.filter((r) => !deleted.has(r.id)) } : c;

/** A comment both have, with what changed in theirs: what it says or its status if that changed there later; replies new to it. */
function mergeComment(ours: Comment, theirs: Comment, deleted: ReadonlySet<string>): { comment: Comment; replies: number; changed: boolean } {
  let c = ours;
  let changed = false;
  if (theirs.changed > ours.changed && (theirs.status !== ours.status || !sameBody(theirs.body, ours.body))) {
    c = { ...c, body: theirs.body, status: theirs.status, changed: theirs.changed };
    changed = true;
  }
  let replies: Reply[] | null = null;
  let added = 0;
  for (const r of theirs.replies) {
    const list: readonly Reply[] = replies ?? c.replies;
    const i = list.findIndex((x) => x.id === r.id);
    if (i >= 0) {
      if (r.changed > list[i].changed && !sameBody(r.body, list[i].body)) {
        replies = list.slice();
        replies[i] = r;
        changed = true;
      }
    } else if (!deleted.has(r.id)) {
      replies = [...list, r];
      added++;
    }
  }
  if (replies) c = { ...c, replies: replies.sort((a, b) => a.at.localeCompare(b.at)) };
  return { comment: c, replies: added, changed };
}

/** A draft both have: their notes and comments in with ours, put on the same text in our draft's script. */
function mergeDraft(ours: Draft, theirs: Draft, deleted: ReadonlySet<string>) {
  const counts = { notes: 0, comments: 0, replies: 0, changed: 0 };

  let notes: Note[] | null = null;
  const freshNotes: Note[] = [];
  // A locked draft takes only comments: its notes stay as they are.
  for (const t of ours.locked ? [] : theirs.notes) {
    const i = ours.notes.findIndex((n) => n.id === t.id);
    if (i >= 0) {
      const o = ours.notes[i];
      if (t.changed > o.changed && !sameBody(t.body, o.body)) {
        (notes ??= ours.notes.slice())[i] = { ...o, body: t.body, changed: t.changed };
        counts.changed++;
      }
    } else if (!deleted.has(t.id)) {
      freshNotes.push(t);
    }
  }
  counts.notes = freshNotes.length;
  const allNotes = freshNotes.length ? [...(notes ?? ours.notes), ...reanchor(freshNotes, theirs.script, ours.script)] : (notes ?? ours.notes);
  const noteIds = new Set(allNotes.map((n) => n.id));

  let comments: Comment[] | null = null;
  const fresh: Comment[] = [];
  for (const t of theirs.comments) {
    const i = ours.comments.findIndex((c) => c.id === t.id);
    if (i >= 0) {
      const m = mergeComment(ours.comments[i], t, deleted);
      if (m.comment !== ours.comments[i]) (comments ??= ours.comments.slice())[i] = m.comment;
      counts.replies += m.replies;
      if (m.changed) counts.changed++;
    } else if (!deleted.has(t.id) && (t.note === null || noteIds.has(t.note))) {
      fresh.push(withoutDeleted(t, deleted));
    }
  }
  counts.comments = fresh.length;
  const allComments = fresh.length ? [...(comments ?? ours.comments), ...reanchor(fresh, theirs.script, ours.script)] : (comments ?? ours.comments);

  const changed = allNotes !== ours.notes || allComments !== ours.comments;
  return { draft: changed ? { ...ours, notes: allNotes, comments: allComments } : ours, counts };
}

/** A draft coming in as a new one: without what was deleted here, and with an id of its own here. */
function asNew(t: Draft, ours: readonly Draft[], deleted: ReadonlySet<string>, name: string, newId: (prefix: string) => string): Draft {
  const id = ours.some((d) => d.id === t.id) || deleted.has(t.id) ? newId("d_") : t.id;
  const notes = t.notes.filter((n) => !deleted.has(n.id));
  const kept = new Set(notes.map((n) => n.id));
  const comments = t.comments.filter((c) => !deleted.has(c.id) && (c.note === null || kept.has(c.note))).map((c) => withoutDeleted(c, deleted));
  return { ...t, id, name, notes, comments };
}

/** What importing each of a file's drafts (`theirs`, from file `from`, named without its extension) would do. */
export function planImport(ours: Board, theirs: Board, from: string): DraftImport[] {
  const deleted = new Set(ours.deleted);
  const names: Draft[] = ours.drafts.slice();
  return theirs.drafts.map((t): DraftImport => {
    const same = sameDraft(ours, t);
    if (same) {
      const { counts } = mergeDraft(same, t, deleted);
      const nothing = counts.notes + counts.comments + counts.replies + counts.changed === 0;
      return { id: t.id, name: t.name, kind: "same", into: same.id, as: same.name, ...counts, nothing, deleted: false };
    }
    const as = newName(t, names, from);
    names.push({ ...t, name: as });
    const d = asNew(t, ours.drafts, deleted, as, () => "");
    return { id: t.id, name: t.name, kind: "new", into: null, as, notes: d.notes.length, comments: d.comments.length, replies: 0, changed: 0, nothing: false, deleted: deleted.has(t.id) };
  });
}

/**
 * This project with the drafts `ids` of `theirs` imported: what's new on
 * those it has, and the rest as new drafts: one changed there, just after
 * the draft it was here; any other, at the end. The same board if nothing
 * comes in.
 */
export function applyImport(ours: Board, theirs: Board, ids: readonly string[], opts: { newId: (prefix: string) => string; from: string }): Board {
  const deleted = new Set(ours.deleted);
  const drafts = ours.drafts.slice();
  let changed = false;
  for (const t of theirs.drafts) {
    if (!ids.includes(t.id)) continue;
    const same = sameDraft({ ...ours, drafts }, t);
    if (same) {
      const i = drafts.indexOf(same);
      let { draft } = mergeDraft(same, t, deleted);
      if (same.id === t.id && hasEditsBeyond(t.edits, same.edits)) draft = { ...draft, edits: mergeEdits(draft.edits, t.edits) };
      if (draft !== same) {
        drafts[i] = draft;
        changed = true;
      }
      continue;
    }
    const d = asNew(t, drafts, deleted, newName(t, drafts, opts.from), opts.newId);
    const after = drafts.findIndex((x) => x.id === t.id);
    drafts.splice(after < 0 ? drafts.length : after + 1, 0, d);
    changed = true;
  }

  const people = { ...ours.people };
  let newPeople = false;
  for (const [id, p] of Object.entries(theirs.people)) {
    if (people[id]) continue;
    people[id] = p;
    newPeople = true;
  }
  if (!changed) return ours;
  return { ...ours, drafts, people: newPeople ? people : ours.people };
}
