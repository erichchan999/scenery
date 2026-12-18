import { batch, signal } from "@preact/signals";
import { UNTITLED, type Board, type CardId, type ColorName, type Point, type Tab } from "./model";
import { DEFAULT_SIDE_SPLIT, DEFAULT_SPLIT, type Camera } from "./geometry";
import type { Sel, Script } from "./script";
import { ONE_GROUP, readGroups, toggleSplit, type Groups } from "./tabs";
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
import { emptyBoard } from "./fileFormat";
import { pasteIntoScratch, pasteIntoTimeline, type ClipItem } from "./clip";

/** The project's content, cards and script: what undo/redo and saving cover. */
export const board = signal<Board>(emptyBoard(UNTITLED));

// View state is saved with the board but isn't part of undo. Kept in separate
// signals so panning the scratch area doesn't re-render the timeline.

/** Share of the height given to the timeline (the rest is scratch area). */
export const split = signal(DEFAULT_SPLIT);

/** Where the scratch area is looking. */
export const camera = signal<Camera>({ pan: { x: 24, y: 44 }, zoom: 1 });

/** How big the timeline's cards are drawn: 1 is 100%. */
export const timelineZoom = signal(1);

/** The tab being worked in: the one showing, or (side by side) the side the keys go to. */
export const tab = signal<Tab>("cards");

/** How the tabs are arranged: one group, a tab at a time, or two side by side. */
export const groups = signal<Groups>(ONE_GROUP);

/** Side by side: the left side's share of the width. */
export const sideSplit = signal(DEFAULT_SIDE_SPLIT);

/** How big the script's page is drawn: 1 is 100%. */
export const scriptZoom = signal(1);

// A new project opens as the last one was left, anywhere in this browser:
// someone who only writes scripts always lands on the script.
const TAB_KEY = "scenery.tab";
const GROUPS_KEY = "scenery.tabGroups";

/** The tab and arrangement last used, in any project. */
export function lastView(): { tab: Tab; groups: Groups } {
  try {
    const t: Tab = localStorage.getItem(TAB_KEY) === "script" ? "script" : "cards";
    return { tab: t, groups: readGroups(JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "null")) };
  } catch {
    return { tab: "cards", groups: ONE_GROUP }; // no storage here (or nothing readable): the default
  }
}

function remember() {
  try {
    localStorage.setItem(TAB_KEY, tab.value);
    localStorage.setItem(GROUPS_KEY, JSON.stringify(groups.value));
  } catch {
    // Not remembered next time; it still applies now.
  }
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
  remember();
}

/** Arrange the tabs (a tab dragged somewhere, say), working in `t`. */
export function arrangeTabs(g: Groups, t: Tab = tab.value) {
  batch(() => {
    groups.value = g;
    showTab(t);
  });
  remember();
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
  /** Select the whole text on start (used when naming a new act break). */
  selectAll?: boolean;
}
/** The card or divider whose text is being edited. */
export const editing = signal<EditTarget | null>(null);

// ---------- Undo history ----------
//
// Each tab has its own: Ctrl+Z on the Script tab never takes back a card
// moved on the Cards tab, nor the other way round. A step remembers the
// project before and after it, and undoing it puts back only what it
// changed (the cards, the script, the title), leaving the rest as it is now.

const HISTORY_LIMIT = 500;

interface Step {
  before: Board;
  after: Board;
  /** For the script: where its caret was before and after, to put it back there. */
  selBefore?: Sel | null;
  selAfter?: Sel | null;
}

const history: Record<Tab, { undo: Step[]; redo: Step[] }> = { cards: { undo: [], redo: [] }, script: { undo: [], redo: [] } };

/** Open while one card or divider is being edited: all its typing is one undo step. */
let group: { start: Board } | null = null;

export const canUndo = signal(false);
export const canRedo = signal(false);
function syncHistory() {
  const h = history[tab.value];
  canUndo.value = h.undo.length > 0 || (tab.value === "cards" && group !== null && board.value !== group.start);
  canRedo.value = h.redo.length > 0;
}

function record(step: Step, where: Tab = tab.value) {
  const h = history[where];
  h.undo.push(step);
  if (h.undo.length > HISTORY_LIMIT) h.undo.shift();
  h.redo = [];
  typing = null;
}

const PARTS = ["title", "cards", "timeline", "scratch", "script", "titlePage"] as const;

/** `current` with whatever changed from `from` to `to` set as in `to`. */
function apply(current: Board, from: Board, to: Board): Board {
  let next = current;
  for (const k of PARTS) if (from[k] !== to[k] && next[k] !== to[k]) next = { ...next, [k]: to[k] };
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

export function undo() {
  stopEditing();
  const h = history[tab.value];
  const step = h.undo.pop();
  if (!step) return;
  h.redo.push(step);
  typing = null;
  batch(() => {
    board.value = apply(board.value, step.after, step.before);
    if (tab.value === "script") scriptCaretRequest.value = { sel: step.selBefore ?? null, n: (scriptCaretRequest.value?.n ?? 0) + 1 };
    pruneSelection();
    syncHistory();
  });
}

export function redo() {
  stopEditing();
  const h = history[tab.value];
  const step = h.redo.pop();
  if (!step) return;
  h.undo.push(step);
  typing = null;
  batch(() => {
    board.value = apply(board.value, step.before, step.after);
    if (tab.value === "script") scriptCaretRequest.value = { sel: step.selAfter ?? null, n: (scriptCaretRequest.value?.n ?? 0) + 1 };
    pruneSelection();
    syncHistory();
  });
}

/** Replace the whole board (opening a file): forgets history and selection. */
export function loadBoard(b: Board) {
  editing.value = null;
  group = null;
  typing = null;
  for (const h of Object.values(history)) {
    h.undo = [];
    h.redo = [];
  }
  board.value = b;
  selection.value = new Set();
  scriptSel.value = null;
  scriptCaretRequest.value = null;
  syncHistory();
}

/** Swap in another version of the board (the file's, after an outside change) as one undoable step. */
export function replaceBoard(b: Board) {
  change(() => b, tab.value);
  pruneSelection();
}

export function renameBoard(title: string) {
  const t = title.trim() || UNTITLED;
  // Unchanged: not a change, so it doesn't end an edit in progress either.
  if (board.value.title !== t) change((b) => ({ ...b, title: t }), tab.value);
}

// ---------- The script ----------

/** Where the script's caret (and selection) is, as the Script tab last saw it; null before it's been there. */
export const scriptSel = signal<Sel | null>(null);

/** How long a pause in typing still counts as the same undo step. */
const TYPING_PAUSE = 1500;

/** The script step that typing in one place carries on: its kind of typing, and when it last did. */
let typing: { step: Step; key: string; time: number } | null = null;

/**
 * A change to the script, in the script's history. `key` names a run of
 * typing ("type:12": letters typed into line 12): changes with the same key
 * in quick succession are one undo step, as long as nothing else happened in
 * between.
 */
export function editScript(lines: Script, selBefore: Sel | null, selAfter: Sel | null, key?: string) {
  const previous = board.value;
  if (lines === previous.script) return;
  const next = { ...previous, script: lines };
  const now = Date.now();
  const h = history.script;
  board.value = next;
  if (key && typing && typing.key === key && now - typing.time < TYPING_PAUSE && h.undo.at(-1) === typing.step && typing.step.after === previous) {
    typing.step.after = next;
    typing.step.selAfter = selAfter;
    typing.time = now;
  } else {
    const step: Step = { before: previous, after: next, selBefore, selAfter };
    record(step, "script");
    if (key) typing = { step, key, time: now };
  }
  syncHistory();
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

function newId(kind: "card" | "divider") {
  const prefix = kind === "card" ? "c_" : "d_";
  for (;;) {
    const id = prefix + Math.random().toString(36).slice(2, 8);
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

/** New section (act break) at a timeline position; by default before the selected timeline item, or at the end. */
export function newActBreak(index = beforeSelectedInTimeline() ?? board.value.timeline.length): string {
  const id = newId("divider");
  createAndEdit(id, (b) => addDivider(b, id, index, "New section"), { selectAll: true });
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
