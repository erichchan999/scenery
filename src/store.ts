import { batch, effect, signal } from "@preact/signals";
import { TABS, UNTITLED, type Block, type Board, type CardId, type ColorName, type Comment, type CommentStatus, type Draft, type Note, type Point, type Tab, type TitlePage } from "./model";
import { DEFAULT_SIDE_SPLIT, DEFAULT_SPLIT, type Camera } from "./geometry";
import { caretAt, type Pos, type Sel, type Script } from "./script";
import { ONE_GROUP, readGroups, readTab, toggleSplit, type Groups } from "./tabs";
import {
  addDivider,
  addScratchCard,
  addTimelineCard,
  duplicateItems,
  idTaken,
  removeItems,
  setColor,
  timelineIndex,
} from "./ops";
import { DEFAULT_VIEW, emptyBoard } from "./fileFormat";
import { pasteIntoScratch, pasteIntoTimeline, type ClipItem } from "./cardClip";
import {
  FIRST_DRAFT,
  addDeleted,
  copyDraft,
  draftIndex,
  draftOf,
  insertDraft,
  nextDraftName,
  randomId,
  removeDraft,
  unusedName,
  updateComment,
  updateDraft,
  updateNote,
  updateReply,
  withPerson,
} from "./drafts";
import { editBetween, mapAnchors, textBetween, type Anchored, type Edit } from "./anchors";
import { cleanBody, isEmptyBody, sameBody } from "./blocks";
import { applyImport } from "./importDraft";
import { recall, recallJSON, remember } from "./prefs";

/** The project's content, cards and script: what undo/redo and saving cover. */
export const board = signal<Board>(emptyBoard(UNTITLED));

// View state is saved with the board but isn't part of undo. Kept in separate
// signals so panning the scratch area doesn't re-render the timeline.

/** Share of the height given to the timeline (the rest is scratch area). */
export const split = signal(DEFAULT_SPLIT);

/** Where the scratch area is looking. */
export const camera = signal<Camera>({ pan: { ...DEFAULT_VIEW.pan }, zoom: DEFAULT_VIEW.zoom });

/** How big the timeline's cards are drawn: 1 is 100%. */
export const timelineZoom = signal(1);

/** The tab being worked in: the one showing, or (side by side) the side the keys go to. */
export const tab = signal<Tab>(TABS[0]);

/** How the tabs are arranged: one group, a tab at a time, or two side by side. */
export const groups = signal<Groups>(ONE_GROUP);

/** Side by side: the left side's share of the width. */
export const sideSplit = signal(DEFAULT_SIDE_SPLIT);

/** How big the script's page is drawn: 1 is 100%. */
export const scriptZoom = signal(1);

/** The draft of the script being worked on, by id. Saved with the project, but not part of undo. */
export const draftId = signal(FIRST_DRAFT);

/** The draft being worked on (the newest, if `draftId` is one that's gone). */
export const currentDraft = (b: Board = board.value): Draft => draftOf(b, draftId.value);

// A draft that's gone (another version of the project loaded, say): work on the newest instead.
effect(() => {
  const b = board.value;
  if (draftIndex(b, draftId.value) < 0) draftId.value = b.drafts[b.drafts.length - 1].id;
});

// A new project opens as the last one was left, anywhere in this browser:
// someone who only writes scripts always lands on the script. (Not under the
// names these had while the cards came first: what's kept there is mostly
// just how the tabs were to begin with, and would hide how they are now.)
const TAB_KEY = "scenery.lastTab";
const GROUPS_KEY = "scenery.lastTabGroups";

/** The tab and arrangement last used, in any project. */
export function lastView(): { tab: Tab; groups: Groups } {
  return { tab: readTab(recall(TAB_KEY)), groups: readGroups(recallJSON(GROUPS_KEY)) };
}

function rememberView() {
  remember(TAB_KEY, tab.value);
  remember(GROUPS_KEY, JSON.stringify(groups.value));
}

/** Work in a tab: show it in its group, and send the keys to it. Remembered as the last used. */
export function showTab(t: Tab) {
  if (tab.value !== t) {
    batch(() => {
      stopEditing();
      tab.value = t;
      syncHistory();
    });
  }
  rememberView();
}

/** Arrange the tabs (a tab dragged somewhere, say), working in `t`. */
export function arrangeTabs(g: Groups, t: Tab = tab.value) {
  batch(() => {
    groups.value = g;
    showTab(t);
  });
  rememberView();
}

/** Ctrl+\: the tabs side by side, or back in one group, showing the one being worked in. */
export function toggleSideBySide() {
  arrangeTabs(toggleSplit(groups.value));
}

/** Selected card and divider ids. */
export const selection = signal<ReadonlySet<string>>(new Set());

export interface EditTarget {
  id: string;
  /** Caret position to start at; end of the text if absent. */
  caret?: number;
  /** Select the whole text on start (used when naming a new divider). */
  selectAll?: boolean;
}
/** The card or divider whose text is being edited. */
export const editing = signal<EditTarget | null>(null);

// ---------- Who's working here ----------

const PERSON_KEY = "scenery.person";
let person: string | null = null;

/**
 * This browser's own person (see Person in model.ts): made the first time
 * it's needed, and remembered here. Everyone is a guest until there are accounts.
 */
export function me(): string {
  if (person) return person;
  person = recall(PERSON_KEY);
  if (!person) {
    // Where there's no storage, someone new each time the page opens.
    person = randomId("p_");
    remember(PERSON_KEY, person);
  }
  return person;
}

/** When it is now, as files keep it. */
const now = () => new Date().toISOString();

// ---------- Undo history ----------
//
// The cards have their own, and so does each draft of the script: Ctrl+Z on
// the Script tab never takes back a card moved on the Cards tab, nor a change
// to another draft. A step remembers the project before and after it, and
// undoing it puts back only what it changed (the cards, the title, a draft's
// script, one comment...), leaving the rest as it is now.

const HISTORY_LIMIT = 500;

interface Step {
  before: Board;
  after: Board;
  /** For the script: where its caret was before and after, to put it back there. */
  selBefore?: Sel | null;
  selAfter?: Sel | null;
  /**
   * A step that brings in a draft and works on it (an import): the draft
   * worked on before it, and the one after. Undone, it goes back to the one
   * before (where Ctrl+Y does it again); redone, on to the one after.
   */
  draftBefore?: string;
  draftAfter?: string;
}

interface History {
  undo: Step[];
  redo: Step[];
}

const cardsHistory: History = { undo: [], redo: [] };
const draftHistories = new Map<string, History>();

/** The cards' history, or the history of the draft being worked on. */
function historyOf(where: Tab): History {
  if (where === "cards") return cardsHistory;
  const id = currentDraft().id;
  let h = draftHistories.get(id);
  if (!h) draftHistories.set(id, (h = { undo: [], redo: [] }));
  return h;
}

/** Open while one card or divider is being edited: all its typing is one undo step. */
let group: { start: Board } | null = null;

export const canUndo = signal(false);
export const canRedo = signal(false);
function syncHistory() {
  const h = historyOf(tab.value);
  canUndo.value = h.undo.length > 0 || (tab.value === "cards" && group !== null && board.value !== group.start);
  canRedo.value = h.redo.length > 0;
}

function record(step: Step, where: Tab = tab.value) {
  const h = historyOf(where);
  h.undo.push(step);
  if (h.undo.length > HISTORY_LIMIT) h.undo.shift();
  h.redo = [];
  typing = null;
}

/** What's on the board, put back together: one without the others could have a card's place but not the card. */
const CARDS = ["cards", "timeline", "scratch"] as const;

/**
 * A list of things with ids (drafts, comments) as it is now, with what
 * changed from `from` to `to` done to it: what that took out goes, what it
 * put in comes (in its place among the rest), and what it changed is
 * changed by `each`. Everything else stays as it is now.
 */
function applyList<T extends { id: string }>(current: readonly T[], from: readonly T[], to: readonly T[], each: (now: T, from: T, to: T) => T): readonly T[] {
  if (from === to) return current;
  const before = new Map(from.map((x) => [x.id, x]));
  const after = new Map(to.map((x) => [x.id, x]));
  let changed = false;
  const out: T[] = [];
  for (const x of current) {
    const f = before.get(x.id);
    const t = after.get(x.id);
    if (f && !t) {
      changed = true;
      continue;
    }
    const n = f && t && f !== t ? each(x, f, t) : x;
    if (n !== x) changed = true;
    out.push(n);
  }
  to.forEach((t, i) => {
    if (before.has(t.id) || out.some((x) => x.id === t.id)) return;
    const prev = i > 0 ? out.findIndex((x) => x.id === to[i - 1].id) : -1;
    out.splice(prev >= 0 ? prev + 1 : Math.min(i, out.length), 0, t);
    changed = true;
  });
  return changed ? out : current;
}

/** A draft as it is now, with what changed in it from `from` to `to`. */
function applyDraft(current: Draft, from: Draft, to: Draft): Draft {
  let d = current;
  for (const k of ["name", "script", "titlePage", "locked"] as const) if (from[k] !== to[k] && d[k] !== to[k]) d = { ...d, [k]: to[k] };
  // Another version's script was loaded since: what's only on that goes with its text.
  const { script } = d;
  const along = <T extends Anchored>(items: readonly T[]) => (current.script === from.script ? items : mapAnchors(items, current.script, script));
  const notes = applyList(along(d.notes), from.notes, to.notes, (_now, _from, t) => t);
  if (notes !== d.notes) d = { ...d, notes };
  const comments = applyList(along(d.comments), from.comments, to.comments, (_now, _from, t) => t);
  if (comments !== d.comments) d = { ...d, comments };
  return d;
}

/** Ids as they are now, with those `from` → `to` added and those it took out taken out. */
function applyIds(current: readonly string[], from: readonly string[], to: readonly string[]): readonly string[] {
  if (from === to) return current;
  const gone = from.filter((id) => !to.includes(id));
  let next = gone.length ? current.filter((id) => !gone.includes(id)) : current;
  next = addDeleted(next, to.filter((id) => !from.includes(id)));
  return next.length === current.length && next.every((id, i) => id === current[i]) ? current : next;
}

/** `current` with whatever changed from `from` to `to` set as in `to`. */
function apply(current: Board, from: Board, to: Board): Board {
  let next = current;
  if (from.title !== to.title && next.title !== to.title) next = { ...next, title: to.title };
  if (CARDS.some((k) => from[k] !== to[k]) && CARDS.some((k) => next[k] !== to[k])) next = { ...next, cards: to.cards, timeline: to.timeline, scratch: to.scratch };
  // A draft deleted since (deleting one isn't a step to undo) isn't brought back.
  const gone = (id: string) => next.deleted.includes(id) && !from.deleted.includes(id) && draftIndex(next, id) < 0;
  const wanted = to.drafts.some((d) => gone(d.id)) ? to.drafts.filter((d) => !gone(d.id)) : to.drafts;
  const drafts = applyList(next.drafts, from.drafts, wanted, applyDraft);
  if (drafts !== next.drafts) next = { ...next, drafts: drafts.length ? drafts : next.drafts };
  const deleted = applyIds(next.deleted, from.deleted, to.deleted);
  if (deleted !== next.deleted) next = { ...next, deleted };
  // Whoever wrote what's back is known again: a version loaded since may have had nothing of theirs.
  if (Object.keys(to.people).some((id) => !(id in next.people))) next = { ...next, people: { ...to.people, ...next.people } };
  return next;
}

/** One undoable change, in the cards' history (or `where`'s). Ends any edit in progress first. */
export function change(fn: (b: Board) => Board, where: Tab = "cards") {
  stopEditing();
  const previous = board.value;
  const next = fn(previous);
  if (next === previous) return;
  board.value = next;
  record({ before: previous, after: next }, where);
  syncHistory();
}

/** A change that's part of the edit in progress (typing). Undone together with it. */
export function editChange(fn: (b: Board) => Board) {
  if (!group) return change(fn);
  board.value = fn(board.value);
  syncHistory();
}

function closeGroup() {
  if (!group) return;
  const { start } = group;
  group = null;
  if (board.value !== start) record({ before: start, after: board.value }, "cards");
  syncHistory();
}

/** Where the script's caret should go once the script tab has drawn an undo or redo; `n` makes each request new. */
export const scriptCaretRequest = signal<{ sel: Sel | null; n: number } | null>(null);

/** Put the script's caret somewhere once the Script tab has drawn the script as it is now. */
function requestCaret(sel: Sel | null) {
  scriptCaretRequest.value = { sel, n: (scriptCaretRequest.value?.n ?? 0) + 1 };
}

export function undo() {
  stopEditing();
  const h = historyOf(tab.value);
  const step = h.undo.pop();
  if (!step) return;
  typing = null;
  batch(() => {
    const was = currentDraft(board.value);
    board.value = apply(board.value, step.after, step.before);
    followScript(was);
    // It took out the draft being worked on (an import undone): back to the one worked on before.
    if (step.draftBefore && draftIndex(board.value, draftId.peek()) < 0) showDraft(step.draftBefore);
    historyOf(tab.value).redo.push(step);
    if (tab.value === "script") requestCaret(step.selBefore ?? null);
    pruneSelection();
    syncHistory();
  });
}

export function redo() {
  stopEditing();
  const h = historyOf(tab.value);
  const step = h.redo.pop();
  if (!step) return;
  typing = null;
  batch(() => {
    const was = currentDraft(board.value);
    board.value = apply(board.value, step.before, step.after);
    followScript(was);
    // It brings in a draft and works on it (an import): on to that draft again.
    if (step.draftAfter && step.draftAfter !== draftId.peek()) showDraft(step.draftAfter);
    historyOf(tab.value).undo.push(step);
    if (tab.value === "script") requestCaret(step.selAfter ?? null);
    pruneSelection();
    syncHistory();
  });
}

/** Goes up as a project's opened. What's on screen is keyed on it, so none of the last project's scrolling or caret is left. */
export const opened = signal(0);

/** Replace the whole board (opening a file): forgets history and selection. */
export function loadBoard(b: Board) {
  editing.value = null;
  group = null;
  typing = null;
  cardsHistory.undo = [];
  cardsHistory.redo = [];
  draftHistories.clear();
  draftSels.clear();
  leftWriting.clear();
  batch(() => {
    opened.value++;
    board.value = b;
    selection.value = new Set();
    scriptSel.value = null;
    scriptCaretRequest.value = null;
    activeComment.value = null;
    activeNote.value = null;
    composer.value = null;
    syncHistory();
  });
}

/** Swap in another version of the board (the file's, after an outside change) as one undoable step. */
export function replaceBoard(b: Board) {
  batch(() => {
    const was = currentDraft();
    change(() => b, tab.value);
    followScript(was);
    pruneSelection();
  });
}

export function renameBoard(title: string) {
  const t = title.trim() || UNTITLED;
  // Unchanged: not a change, so it doesn't end an edit in progress either.
  if (board.value.title !== t) change((b) => ({ ...b, title: t }), tab.value);
}

// ---------- The script ----------

/** Where the script's caret (and selection) is, as the Script tab last saw it; null before it's been there. */
export const scriptSel = signal<Sel | null>(null);

/** How long a pause in typing still counts as the same undo step (in the script, and in some script in a comment or note). */
export const TYPING_PAUSE = 1500;

/** The script step that typing in one place carries on: its kind of typing, and when it last did. */
let typing: { step: Step; key: string; time: number } | null = null;

/**
 * A change to the script, in the draft's history. `key` names a run of
 * typing ("type:12": letters typed into line 12): changes with the same key
 * in quick succession are one undo step, as long as nothing else happened in
 * between. Notes and comments move with the text they're on.
 */
export function editScript(lines: Script, selBefore: Sel | null, selAfter: Sel | null, key?: string) {
  const previous = board.value;
  const d = currentDraft(previous);
  if (lines === d.script || d.locked) return;
  const c = editBetween(d.script, lines, selBefore);
  const next = updateDraft(previous, d.id, (x) =>
    ({ ...x, script: lines, notes: mapAnchors(x.notes, x.script, lines, c), comments: mapAnchors(x.comments, x.script, lines, c) }),
  );
  moveComposer(d.script, lines, c);
  const time = Date.now();
  const h = historyOf("script");
  board.value = next;
  if (key && typing && typing.key === key && time - typing.time < TYPING_PAUSE && h.undo.at(-1) === typing.step && typing.step.after === previous) {
    typing.step.after = next;
    typing.step.selAfter = selAfter;
    typing.time = time;
  } else {
    const step: Step = { before: previous, after: next, selBefore, selAfter };
    record(step, "script");
    if (key) typing = { step, key, time };
  }
  syncHistory();
}

/**
 * A change to the draft being worked on, as one step in its history: its
 * title page, its comments, its script all at once (an import). `also`
 * changes the rest of the project in the same step (the title, say).
 */
export function changeDraft(fn: (d: Draft) => Draft, also?: (b: Board) => Board) {
  if (isLocked()) return;
  change((b) => {
    const next = updateDraft(b, currentDraft(b).id, fn);
    return also ? also(next) : next;
  }, "script");
}

// ---------- Drafts ----------

/** The draft being worked on is locked: its script, title page and notes can't be changed (see Draft.locked). */
export const isLocked = (b: Board = board.value) => currentDraft(b).locked === true;

/** What's said when something would change a locked draft. */
export const LOCKED = "This draft is locked. Unlock it in the drafts menu to change it.";

/** Lock the draft being worked on, or unlock it: a step in its history. */
export function toggleLock() {
  const flip = (d: Draft): Draft => {
    if (!d.locked) return { ...d, locked: true };
    const { locked: _, ...rest } = d;
    return rest;
  };
  change((b) => updateDraft(b, currentDraft(b).id, flip), "script");
  // Locked, nothing's being picked for a line or typed into a note.
  if (isLocked() && composer.peek()?.kind === "note") composer.value = null;
}

/** Where the caret was left in each draft, to put it back there. */
const draftSels = new Map<string, Sel | null>();

/** The comment or note left half written on a draft, to go on with when it's worked on again; and the draft as it was then. */
const leftWriting = new Map<string, { composer: Composer; draft: Draft }>();

/** Work on another draft: its own undo history, the caret where it was left in it, and what was half written on it. */
export function showDraft(id: string) {
  const from = draftId.peek();
  if (draftIndex(board.value, id) < 0 || id === from) return;
  batch(() => {
    stopEditing();
    // Its caret, to put back (unless it's a draft that's gone).
    if (draftIndex(board.value, from) >= 0) {
      draftSels.set(from, scriptSel.value);
      const c = composer.value;
      if (c && isHalfWritten(c)) leftWriting.set(from, { composer: c, draft: currentDraft() });
    }
    typing = null;
    draftId.value = id;
    const left = leftWriting.get(id);
    leftWriting.delete(id);
    composer.value = left?.composer ?? null;
    if (left) followScript(left.draft);
    activeComment.value = null;
    activeNote.value = composer.value?.note ?? null;
    const sel = draftSels.get(id) ?? caretAt(0, 0);
    scriptSel.value = sel;
    requestCaret(sel);
    syncHistory();
  });
}

/** The draft before (-1) or after (1) the one being worked on, if there is one. */
export function stepDraft(step: -1 | 1) {
  const i = draftIndex(board.value, currentDraft().id) + step;
  const d = board.value.drafts[i];
  if (d) showDraft(d.id);
}

/**
 * A new draft, a copy of the one being worked on (its open comments too),
 * named "Draft n", and work on it, the caret where it was. Made, not undone:
 * delete it to take it back.
 */
export function newDraft(): string {
  const b = board.value;
  const d = currentDraft(b);
  const id = randomId("d_");
  const made = copyDraft(d, { id, name: nextDraftName(b.drafts), made: now(), newId: randomId });
  batch(() => {
    stopEditing();
    board.value = insertDraft(b, made);
    draftSels.set(id, scriptSel.value);
    showDraft(id);
  });
  return id;
}

/** Rename a draft (blank: as it was), in the history of the draft being worked on. */
export function renameDraft(id: string, name: string) {
  const n = name.trim();
  const d = board.value.drafts[draftIndex(board.value, id)];
  if (!d || !n || d.name === n) return;
  change((b) => updateDraft(b, id, (x) => ({ ...x, name: n })), "script");
}

/**
 * Delete a draft, with its comments and its undo history; the last one
 * can't go. Working on it, work on the one before it (or, if it was the
 * first, the one after). Not undone: the menu asks first.
 */
export function deleteDraft(id: string) {
  const b = board.value;
  const i = draftIndex(b, id);
  if (i < 0 || b.drafts.length <= 1) return;
  const next = b.drafts[i > 0 ? i - 1 : 1];
  batch(() => {
    stopEditing();
    if (currentDraft(b).id === id) showDraft(next.id);
    board.value = removeDraft(board.value, id);
    draftHistories.delete(id);
    draftSels.delete(id);
    leftWriting.delete(id);
    syncHistory();
  });
}

// ---------- Notes and comments ----------

/** The comment picked out in the margin: its card to the fore, its text marked more strongly. */
export const activeComment = signal<string | null>(null);

/** The note picked out beside the page: its card to the fore, its line to the script drawn more strongly. */
export const activeNote = signal<string | null>(null);

/** A comment or a note being written, on part of the draft being worked on; or a comment on one of its notes. */
export interface Composer {
  /** Its own number, from when it was started: the same card all the while, as it moves with the text. */
  id: number;
  kind: "comment" | "note";
  from: Pos;
  to: Pos;
  /** A note on the whole element `from` is in. */
  element: boolean;
  /** A comment on a note: its id. */
  note: string | null;
}
export const composer = signal<Composer | null>(null);

/**
 * What's half written, by what it's for: a new comment or note (its
 * `newKey`), a change to one or to a reply (its id), or a reply. Its box goes
 * with a look at the cards, say, or at another draft; back, it has this in it
 * again. Until the page is closed.
 */
export const halfWritten = new Map<string, Block[]>();
export const newKey = (c: Composer) => `new ${c.id}`;

/** Something's been written in it so far. */
export const isHalfWritten = (c: Composer) => !isEmptyBody(halfWritten.get(newKey(c)) ?? []);

/** A comment or note still being written stays on the same text as the script changes under it. */
function moveComposer(old: Script, next: Script, change?: Edit | null) {
  const c = composer.peek();
  if (!c) return;
  const [moved] = mapAnchors([c], old, next, change);
  if (moved !== c) composer.value = moved;
}

/**
 * After an undo or redo, or another version loaded: what's still being
 * written on the draft being worked on (`was`, before it) stays on the same
 * text; or goes, if there's nothing for it to be on now.
 */
function followScript(was: Draft) {
  const c = composer.peek();
  if (!c) return;
  const now = board.value.drafts.find((d) => d.id === was.id);
  if (!now || (c.kind === "note" && now.locked) || (c.note !== null && !now.notes.some((n) => n.id === c.note))) composer.value = null;
  else moveComposer(was.script, now.script);
}

/**
 * A change to the notes or comments of the draft being worked on, as one
 * step in its history. Who wrote a comment or reply in it, `by`, is someone
 * the project knows.
 */
function changeDraftNotes(fn: (d: Draft) => Draft, by?: string) {
  change((b) => {
    const next = updateDraft(b, currentDraft(b).id, fn);
    return by && next !== b ? withPerson(next, by) : next;
  }, "script");
}

/** Where on the draft a comment is: some of its text, or one of its notes. */
type CommentOn = { from: Pos; to: Pos; note?: null } | { note: string };

/** Write a comment on part of the draft being worked on, or on one of its notes; it's picked out. Null if it says nothing. */
export function addComment(on: CommentOn, body: readonly Block[]): string | null {
  const said = cleanBody(body);
  const note = on.note ?? null;
  // On a note: where the note is (what it's on, for the order comments come in).
  const onNote = note === null ? null : currentDraft().notes.find((n) => n.id === note);
  if (said.length === 0 || onNote === undefined) return null;
  const id = randomId("k_");
  const at = now();
  const by = me();
  changeDraftNotes((d) => {
    const from = "from" in on ? on.from : onNote!.from;
    const to = "to" in on ? on.to : onNote!.from;
    const c: Comment = { id, by, at, note, from, to, quote: note === null ? textBetween(d.script, from, to) : "", body: said, status: "open", replies: [] };
    return { ...d, comments: [...d.comments, c] };
  }, by);
  batch(() => {
    composer.value = null;
    activeComment.value = id;
  });
  return id;
}

/** A comment, reply or note saying `said` instead; the same one if that's what it says. */
const reworded = <T extends { body: readonly Block[] }>(x: T, said: Block[]): T => (sameBody(x.body, said) ? x : { ...x, body: said });

/** Change what a comment says (it can't say nothing). */
export function editComment(id: string, body: readonly Block[]) {
  const said = cleanBody(body);
  if (said.length === 0) return;
  changeDraftNotes((d) => updateComment(d, id, (c) => reworded(c, said)));
}

/** Resolve a comment, or reopen it. */
export function setCommentStatus(id: string, status: CommentStatus) {
  changeDraftNotes((d) => updateComment(d, id, (c) => (c.status === status ? c : { ...c, status })));
  if (status !== "open" && activeComment.value === id && !showResolved.value) activeComment.value = null;
}

/** Delete a comment and its replies. */
export function deleteComment(id: string) {
  change((b) => {
    const d = currentDraft(b);
    if (!d.comments.some((c) => c.id === id)) return b;
    return updateDraft(b, d.id, (x) => ({ ...x, comments: x.comments.filter((c) => c.id !== id) }));
  }, "script");
  if (activeComment.value === id) activeComment.value = null;
}

export function addReply(id: string, body: readonly Block[]) {
  const said = cleanBody(body);
  if (said.length === 0) return;
  const reply = { id: randomId("r_"), by: me(), at: now(), body: said };
  changeDraftNotes((d) => updateComment(d, id, (c) => ({ ...c, replies: [...c.replies, reply] })), reply.by);
}

export function editReply(id: string, rid: string, body: readonly Block[]) {
  const said = cleanBody(body);
  if (said.length === 0) return;
  changeDraftNotes((d) => updateReply(d, id, rid, (r) => reworded(r, said)));
}

export function deleteReply(id: string, rid: string) {
  change((b) => {
    const d = currentDraft(b);
    return updateDraft(b, d.id, (x) => updateComment(x, id, (c) => (c.replies.some((r) => r.id === rid) ? { ...c, replies: c.replies.filter((r) => r.id !== rid) } : c)));
  }, "script");
}

/** Write a note on part of the draft being worked on (`element`: on the whole element `from` is in); it's picked out. Null if it says nothing. */
export function addNote(from: Pos, to: Pos, element: boolean, body: readonly Block[]): string | null {
  const said = cleanBody(body);
  if (said.length === 0 || isLocked()) return null;
  const id = randomId("n_");
  changeDraftNotes((d) => {
    const n: Note = { id, element, from, to, quote: textBetween(d.script, from, to), body: said };
    return { ...d, notes: [...d.notes, n] };
  });
  batch(() => {
    composer.value = null;
    activeNote.value = id;
  });
  return id;
}

/** Change what a note says (it can't say nothing). */
export function editNote(id: string, body: readonly Block[]) {
  const said = cleanBody(body);
  if (said.length === 0 || isLocked()) return;
  changeDraftNotes((d) => updateNote(d, id, (n) => reworded(n, said)));
}

/** Delete a note, and the comments on it. */
export function deleteNote(id: string) {
  if (isLocked()) return;
  change((b) => {
    const d = currentDraft(b);
    if (!d.notes.some((n) => n.id === id)) return b;
    return updateDraft(b, d.id, (x) => ({ ...x, notes: x.notes.filter((n) => n.id !== id), comments: x.comments.filter((c) => c.note !== id) }));
  }, "script");
  batch(() => {
    if (activeNote.value === id) activeNote.value = null;
    // A comment being written on it: there's nothing for it to be on now.
    if (composer.value?.note === id) composer.value = null;
    const c = activeComment.value;
    if (c && !currentDraft().comments.some((x) => x.id === c)) activeComment.value = null;
  });
}

/**
 * What's shown beside the page: the comments (and their marks on the text),
 * those resolved too, and the notes. All but the resolved ones on to begin
 * with; remembered in this browser.
 */
export interface Shown {
  comments: boolean;
  resolved: boolean;
  notes: boolean;
}
const SHOW_KEY = "scenery.margins.2";
/** Kept from when Show resolved was on to begin with (and saved so with the rest): read for the rest. */
const OLD_SHOW_KEY = "scenery.margins";
function readShow(): Shown {
  const now = recall(SHOW_KEY) !== null;
  const v = recallJSON(now ? SHOW_KEY : OLD_SHOW_KEY) as Partial<Record<keyof Shown, unknown>> | null;
  return { comments: v?.comments !== false, resolved: now && v?.resolved === true, notes: v?.notes !== false };
}
const shown = readShow();
export const showComments = signal(shown.comments);
export const showResolved = signal(shown.resolved);
export const showNotes = signal(shown.notes);
export function setShown(patch: Partial<Shown>) {
  const next: Shown = { comments: showComments.peek(), resolved: showResolved.peek(), notes: showNotes.peek(), ...patch };
  batch(() => {
    showComments.value = next.comments;
    showResolved.value = next.resolved;
    showNotes.value = next.notes;
    if (!next.comments) activeComment.value = null;
    if (!next.notes) activeNote.value = null;
    const c = composer.value;
    if (c && ((c.kind === "comment" && !next.comments) || (c.kind === "note" && !next.notes))) composer.value = null;
  });
  remember(SHOW_KEY, JSON.stringify(next));
}

/**
 * The Script tab shows the title page before page 1: on to begin with;
 * remembered in this browser. Only on screen: printing and exporting always
 * have it.
 */
const TITLE_PAGE_KEY = "scenery.titlePage";
export const showTitlePage = signal(recall(TITLE_PAGE_KEY) !== "hidden");
export function setTitlePageShown(on: boolean) {
  showTitlePage.value = on;
  remember(TITLE_PAGE_KEY, on ? "shown" : "hidden");
}

/**
 * An import: the project as it is after it, with `target` the draft it
 * brought in or changed, which is worked on. One step in that draft's
 * history: Ctrl+Z there takes it all back, and goes back to the draft
 * worked on before.
 */
function imported(before: Board, after: Board, target: string) {
  const was = currentDraft(before).id;
  batch(() => {
    stopEditing();
    board.value = after;
    showDraft(target);
    record({ before, after, draftBefore: was, draftAfter: target }, "script");
    syncHistory();
  });
}

/**
 * Import drafts `ids` of another project file (see importDraft.ts), each as
 * a new draft at the end, as one step in the history of the first of them,
 * which is worked on: Ctrl+Z there takes it all back. That draft; null if
 * none came in.
 */
export function importDrafts(theirs: Board, ids: readonly string[], from: string): Draft | null {
  const before = board.value;
  const after = applyImport(before, theirs, ids, { newId: randomId, from });
  if (after === before) return null;
  const target = after.drafts[before.drafts.length];
  imported(before, after, target.id);
  return target;
}

/**
 * A script from another program's file, as a new draft at the end, worked
 * on: named `name` (or "name 2"... if a draft has that name), its title page
 * the file's, or else the one of the draft being worked on, as New draft's
 * is. `title` names the project too. Ctrl+Z on it takes it out again.
 */
export function importAsDraft(name: string, script: Script, titlePage: TitlePage | null, title?: string): Draft {
  const before = board.value;
  const d: Draft = {
    id: randomId("d_"),
    name: unusedName(name.trim() || nextDraftName(before.drafts), before.drafts),
    made: now(),
    script,
    titlePage: titlePage ?? currentDraft(before).titlePage,
    notes: [],
    comments: [],
  };
  let after = insertDraft(before, d);
  if (title && title !== after.title) after = { ...after, title };
  imported(before, after, d.id);
  return d;
}

// ---------- Selection ----------

export function selectOnly(id: string) {
  if (selection.value.size !== 1 || !selection.value.has(id)) selection.value = new Set([id]);
}

export function toggleSelected(id: string) {
  const next = new Set(selection.value);
  if (!next.delete(id)) next.add(id);
  selection.value = next;
}

/** Select everything in one area (or both). */
export function selectAll(area: "timeline" | "scratch" | "all") {
  stopEditing();
  const b = board.value;
  const ids = [
    ...(area !== "scratch" ? b.timeline.map((i) => i.id) : []),
    ...(area !== "timeline" ? Object.keys(b.scratch) : []),
  ];
  selection.value = new Set(ids);
}

export function clearSelection() {
  if (selection.value.size) selection.value = new Set();
}

function pruneSelection() {
  const b = board.value;
  const kept = [...selection.value].filter((id) => idTaken(b, id));
  if (kept.length !== selection.value.size) selection.value = new Set(kept);
}

// ---------- Editing ----------

export function startEditing(target: EditTarget) {
  if (editing.value?.id === target.id) {
    editing.value = target; // already editing it: just move the caret
    return;
  }
  stopEditing();
  group = { start: board.value };
  selection.value = new Set([target.id]);
  editing.value = target;
}

export function stopEditing() {
  if (!editing.value) return;
  editing.value = null;
  closeGroup();
}

/** A new card's or divider's id, not one the board has. */
function newId(kind: "card" | "divider") {
  for (;;) {
    const id = randomId(kind === "card" ? "c_" : "d_");
    if (!idTaken(board.value, id)) return id;
  }
}

/**
 * Create something and start typing into it, as one undo step. It stays
 * even if nothing is typed: a card with nothing on it is still a card.
 */
function createAndEdit(id: string, create: (b: Board) => Board, target: Omit<EditTarget, "id">) {
  stopEditing();
  group = { start: board.value };
  board.value = create(board.value);
  selection.value = new Set([id]);
  editing.value = { id, ...target };
  syncHistory();
}

// ---------- Actions ----------

export function newScratchCard(at: Point): CardId {
  const id = newId("card");
  createAndEdit(id, (b) => addScratchCard(b, id, at), {});
  return id;
}

/** Timeline positions of the selected items. */
function selectedTimelineIndexes() {
  const b = board.value;
  return [...selection.value].map((id) => timelineIndex(b, id)).filter((i) => i >= 0);
}

/** Just after the last selected timeline item; null if nothing in the timeline is selected. */
export function afterSelectedInTimeline(): number | null {
  const indexes = selectedTimelineIndexes();
  return indexes.length ? Math.max(...indexes) + 1 : null;
}

/** New scene at a timeline position; by default after the selected timeline item, or at the end. */
export function newTimelineCard(index = afterSelectedInTimeline() ?? board.value.timeline.length): CardId {
  const id = newId("card");
  createAndEdit(id, (b) => addTimelineCard(b, id, index), {});
  return id;
}

/** Just before the first selected timeline item; null if nothing in the timeline is selected. */
function beforeSelectedInTimeline(): number | null {
  const indexes = selectedTimelineIndexes();
  return indexes.length ? Math.min(...indexes) : null;
}

/** A new divider at a timeline position; by default before the selected timeline item, or at the end. */
export function newDivider(index = beforeSelectedInTimeline() ?? board.value.timeline.length): string {
  const id = newId("divider");
  createAndEdit(id, (b) => addDivider(b, id, index, "New divider"), { selectAll: true });
  return id;
}

export function deleteSelection() {
  const ids = selection.value;
  if (ids.size === 0) return;
  change((b) => removeItems(b, ids));
  selection.value = new Set();
}

export function duplicateSelection() {
  if (selection.value.size === 0) return;
  let created: string[] = [];
  change((b) => {
    const result = duplicateItems(b, selection.value, newId);
    created = result.created;
    return result.board;
  });
  if (created.length) selection.value = new Set(created);
}

/** Where a paste goes: before an index in the timeline, or into the scratch area (see pasteIntoScratch). */
export type PasteTarget = { timeline: number } | { scratch: Point | null };

/** Paste copied items as one undo step; the copies become the selection. */
export function pasteItems(items: ClipItem[], target: PasteTarget): string[] {
  let created: string[] = [];
  change((b) => {
    const r = "timeline" in target ? pasteIntoTimeline(b, items, target.timeline, newId) : pasteIntoScratch(b, items, target.scratch, newId);
    created = r.created;
    return r.board;
  });
  if (created.length) selection.value = new Set(created);
  return created;
}

export function colorSelection(color: ColorName | null) {
  const ids = selection.value;
  change((b) => setColor(b, ids, color));
}
