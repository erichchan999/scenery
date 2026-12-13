import { signal } from "@preact/signals";
import { UNTITLED, type Board, type CardId, type ColorName, type Point } from "./model";
import { DEFAULT_SPLIT, type Camera } from "./geometry";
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

/** The board's content: what undo/redo and saving cover. */
export const board = signal<Board>(emptyBoard(UNTITLED));

// View state is saved with the board but isn't part of undo. Kept in separate
// signals so panning the scratch area doesn't re-render the timeline.

/** Share of the height given to the timeline (the rest is scratch area). */
export const split = signal(DEFAULT_SPLIT);

/** Where the scratch area is looking. */
export const camera = signal<Camera>({ pan: { x: 24, y: 44 }, zoom: 1 });

/** How big the timeline's cards are drawn: 1 is 100%. */
export const timelineZoom = signal(1);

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

const HISTORY_LIMIT = 500;
let undoStack: Board[] = [];
let redoStack: Board[] = [];
/** Open while one card or divider is being edited: all its typing is one undo step. */
let group: { start: Board } | null = null;

export const canUndo = signal(false);
export const canRedo = signal(false);
function syncHistory() {
  canUndo.value = undoStack.length > 0 || (group !== null && board.value !== group.start);
  canRedo.value = redoStack.length > 0;
}

function record(previous: Board) {
  undoStack.push(previous);
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack = [];
}

/** One undoable change. Ends any edit in progress first. */
export function change(fn: (b: Board) => Board) {
  stopEditing();
  const previous = board.value;
  const next = fn(previous);
  if (next === previous) return;
  board.value = next;
  record(previous);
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
  if (board.value !== start) record(start);
  syncHistory();
}

export function undo() {
  stopEditing();
  const previous = undoStack.pop();
  if (!previous) return;
  redoStack.push(board.value);
  board.value = previous;
  pruneSelection();
  syncHistory();
}

export function redo() {
  stopEditing();
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(board.value);
  board.value = next;
  pruneSelection();
  syncHistory();
}

/** Replace the whole board (opening a file): forgets history and selection. */
export function loadBoard(b: Board) {
  editing.value = null;
  group = null;
  undoStack = [];
  redoStack = [];
  board.value = b;
  selection.value = new Set();
  syncHistory();
}

/** Swap in another version of the board (the file's, after an outside change) as one undoable step. */
export function replaceBoard(b: Board) {
  change(() => b);
  pruneSelection();
}

export function renameBoard(title: string) {
  const t = title.trim() || UNTITLED;
  // Unchanged: not a change, so it doesn't end an edit in progress either.
  if (board.value.title !== t) change((b) => ({ ...b, title: t }));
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
