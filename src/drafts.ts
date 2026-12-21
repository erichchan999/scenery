// The script's drafts, and the notes and comments on them: pure changes to
// a project. store.ts makes them, as undoable steps where they should be.
// See SCOPE.md, "Drafts", "Notes" and "Comments".

import { GUEST, emptyTitlePage, type Board, type Comment, type Draft, type Note, type Reply, type TitlePage } from "./model";
import { comparePos, emptyScript, type Pos, type Script } from "./script";

/** A project's first draft's id: the one it's made with, or that a file from before drafts opens with. */
export const FIRST_DRAFT = "d1";

/**
 * A new id: `prefix` ("c_" a card, "d_" a divider or a draft, "n_" a note,
 * "k_" a comment, "r_" a reply, "p_" a person; none for a project kept in
 * this browser), then random letters and digits, enough that two copies of
 * a project never make the same one.
 */
export function randomId(prefix: string): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/** A draft's name as made: "Draft 1", "Draft 2"... */
export const draftNumberName = (n: number) => `Draft ${n}`;

/** A project's first draft: an empty script, or what a file from before drafts had. */
export function firstDraft(script: Script = emptyScript(), titlePage: TitlePage = emptyTitlePage(), made = "", by = ""): Draft {
  return { id: FIRST_DRAFT, name: draftNumberName(1), made, from: null, by, edits: {}, script, titlePage, notes: [], comments: [] };
}

/** Where draft `id` is in the list; -1 if there's none. */
export const draftIndex = (b: Board, id: string | null) => (id === null ? -1 : b.drafts.findIndex((d) => d.id === id));

/** Draft `id`; or, if there's no such draft, the newest. */
export function draftOf(b: Board, id: string | null): Draft {
  const i = draftIndex(b, id);
  return b.drafts[i < 0 ? b.drafts.length - 1 : i];
}

/** `items` with the one with id `id` changed by `fn`; the same list if there's none, or it changes nothing. */
export function updateById<T extends { id: string }>(items: readonly T[], id: string, fn: (x: T) => T): readonly T[] {
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return items;
  const x = fn(items[i]);
  if (x === items[i]) return items;
  const out = items.slice();
  out[i] = x;
  return out;
}

/** `b` with draft `id` changed by `fn`; the same board if it changes nothing. */
export function updateDraft(b: Board, id: string, fn: (d: Draft) => Draft): Board {
  const drafts = updateById(b.drafts, id, fn);
  return drafts === b.drafts ? b : { ...b, drafts };
}

/** "Draft 3": one more than the highest "Draft n" so far, or than how many drafts there are. */
export function nextDraftName(drafts: readonly Pick<Draft, "name">[]): string {
  let n = drafts.length;
  for (const d of drafts) {
    const m = /^draft (\d+)$/i.exec(d.name.trim());
    if (m) n = Math.max(n, Number(m[1]));
  }
  return draftNumberName(n + 1);
}

/** A name no draft has yet: `base`, or "base 2", "base 3"... */
export function unusedName(base: string, drafts: readonly Pick<Draft, "name">[]): string {
  const taken = new Set(drafts.map((d) => d.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** A draft's name, never blank. */
export const draftName = (d: Pick<Draft, "name">, i = 0) => d.name.trim() || draftNumberName(i + 1);

export interface NewDraft {
  id: string;
  name: string;
  by: string;
  made: string;
  /** A new id for each note, comment and reply copied. */
  newId: (prefix: string) => string;
}

/**
 * A new draft that's a copy of `d`: its script, its title page, its notes,
 * and the comments still open on it (copies, with ids of their own: dealing
 * with one in the new draft leaves the old one as it was).
 */
export function copyDraft(d: Draft, n: NewDraft): Draft {
  const noteIds = new Map(d.notes.map((x) => [x.id, n.newId("n_")]));
  const notes = d.notes.map((x) => ({ ...x, id: noteIds.get(x.id)! }));
  const comments = d.comments
    .filter((c) => c.status === "open" && (c.note === null || noteIds.has(c.note)))
    .map((c) => ({ ...c, id: n.newId("k_"), note: c.note === null ? null : noteIds.get(c.note)!, replies: c.replies.map((r) => ({ ...r, id: n.newId("r_") })) }));
  return { id: n.id, name: n.name, made: n.made, from: d.id, by: n.by, edits: {}, script: d.script, titlePage: d.titlePage, notes, comments };
}

/**
 * `d` with new ids, its own and its notes', comments' and replies' (a
 * comment on a note kept on it), so that it never shares one with anything
 * already here: a draft brought in from another file.
 */
export function withNewIds(d: Draft, newId: (prefix: string) => string): Draft {
  const noteIds = new Map(d.notes.map((x) => [x.id, newId("n_")]));
  const notes = d.notes.map((x) => ({ ...x, id: noteIds.get(x.id)! }));
  const comments = d.comments
    .filter((c) => c.note === null || noteIds.has(c.note))
    .map((c) => ({ ...c, id: newId("k_"), note: c.note === null ? null : noteIds.get(c.note)!, replies: c.replies.map((r) => ({ ...r, id: newId("r_") })) }));
  return { ...d, id: newId("d_"), notes, comments };
}

/** `b` with `d` put in after draft `after` (at the end, if there's no such draft). */
export function insertDraft(b: Board, d: Draft, after: string | null = null): Board {
  const i = draftIndex(b, after);
  const drafts = b.drafts.slice();
  drafts.splice(i < 0 ? drafts.length : i + 1, 0, d);
  return { ...b, drafts };
}

/** `b` without draft `id`, which is remembered as deleted. The last draft can't go. */
export function removeDraft(b: Board, id: string): Board {
  if (b.drafts.length <= 1 || draftIndex(b, id) < 0) return b;
  return { ...b, drafts: b.drafts.filter((d) => d.id !== id), deleted: addDeleted(b.deleted, [id]) };
}

/** The ids deleted, with some more. */
export function addDeleted(deleted: readonly string[], ids: readonly string[]): readonly string[] {
  const more = ids.filter((id) => !deleted.includes(id));
  return more.length ? [...deleted, ...more] : deleted;
}

// ---------- Changes to the text, by copy ----------

/** One more change to a draft's text, made in `copy`. */
export const bumpEdits = (edits: Readonly<Record<string, number>>, copy: string): Record<string, number> => ({ ...edits, [copy]: (edits[copy] ?? 0) + 1 });

/** `a` has changes `b` doesn't: some copy has made more of them in `a`. */
export const hasEditsBeyond = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>) =>
  Object.entries(a).some(([copy, n]) => n > (b[copy] ?? 0));

/** Every change either has seen. */
export function mergeEdits(a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  if (!hasEditsBeyond(b, a)) return a;
  const out: Record<string, number> = { ...a };
  for (const [copy, n] of Object.entries(b)) out[copy] = Math.max(out[copy] ?? 0, n);
  return out;
}

// ---------- People ----------

/** What someone is called: their name, or (as everyone is, until there are accounts) "Guest". */
export const personName = (b: Pick<Board, "people">, id: string) => b.people[id]?.name.trim() || GUEST;

/** `b` knowing person `id`, as a guest if they're new to it. */
export function withPerson(b: Board, id: string): Board {
  if (!id || b.people[id]) return b;
  return { ...b, people: { ...b.people, [id]: { name: GUEST } } };
}

// ---------- Notes ----------

/** `d` with note `id` changed by `fn`; the same draft if it changes nothing. */
export function updateNote(d: Draft, id: string, fn: (n: Note) => Note): Draft {
  const notes = updateById(d.notes, id, fn);
  return notes === d.notes ? d : { ...d, notes };
}

// ---------- Comments ----------

/** `d` with comment `id` changed by `fn`; the same draft if it changes nothing. */
export function updateComment(d: Draft, id: string, fn: (c: Comment) => Comment): Draft {
  const comments = updateById(d.comments, id, fn);
  return comments === d.comments ? d : { ...d, comments };
}

/** `d` with reply `rid` to comment `cid` changed by `fn`; the same draft if it changes nothing. */
export function updateReply(d: Draft, cid: string, rid: string, fn: (r: Reply) => Reply): Draft {
  return updateComment(d, cid, (c) => {
    const replies = updateById(c.replies, rid, fn);
    return replies === c.replies ? c : { ...c, replies };
  });
}

/** Where a comment is in the script: where its text starts, or (one on a note) where the note's does. */
export function placeOf(d: Pick<Draft, "notes">, c: { from: Pos; note: string | null }): Pos {
  if (c.note === null) return c.from;
  return d.notes.find((x) => x.id === c.note)?.from ?? c.from;
}

/** Comments in the order they come in the script; on the same place, those on a note after those on the text, then the older first. */
export const byPlace = (d: Pick<Draft, "notes">) => (a: Comment, b: Comment) =>
  comparePos(placeOf(d, a), placeOf(d, b)) || Number(a.note !== null) - Number(b.note !== null) || comparePos(a.to, b.to) || a.at.localeCompare(b.at);

/** Notes in the order they come in the script; on the same place, the older first. */
export const notesByPlace = (a: Note, b: Note) => comparePos(a.from, b.from) || comparePos(a.to, b.to) || a.at.localeCompare(b.at);

/** Still to be dealt with. */
export const isOpen = (c: Comment) => c.status === "open";
