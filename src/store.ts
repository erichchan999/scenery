import { signal } from "@preact/signals";
import type { Board, CardId, ColorName, Point } from "./model";
import { DEFAULT_SPLIT, type Camera } from "./geometry";
import {
  addDivider,
  addScratchCard,
  addTimelineCard,
  duplicateItems,
  idTaken,
  isBlank,
  removeItems,
  setColor,
  timelineIndex,
} from "./ops";
import { emptyBoard } from "./fileFormat";
import { pasteIntoScratch, pasteIntoTimeline, type ClipItem } from "./clip";

/** The board's content: what undo/redo and saving cover. */
export const board = signal<Board>(emptyBoard("Untitled"));

// View state is saved with the board but isn't part of undo. Kept in separate
// signals so panning the scratch area doesn't re-render the timeline.

/** Share of the height given to the timeline (the rest is scratch area). */
export const split = signal(DEFAULT_SPLIT);

/** Where the scratch area is looking. */
export const camera = signal<Camera>({ pan: { x: 24, y: 44 }, zoom: 1 });

/** Selected card and divider ids. */
export const selection = signal<ReadonlySet<string>>(new Set());

export type EditField = "heading" | "summary" | "label";
export interface EditTarget {
  id: string;
  field: EditField;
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
let group: { start: Board; newId?: string } | null = null;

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
  const { start, newId } = group;
  group = null;
  // A brand-new card left empty is dropped as if it never existed.
  const created = newId ? board.value.cards[newId] : undefined;
  if (created && isBlank(created)) {
    board.value = start;
    pruneSelection();
  } else if (board.value !== start) {
    record(start);
  }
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

/**
 * The board as it should be written out (to the browser or a file). A new
 * card that's still blank is left out: it's dropped if the edit ends that
 * way, and closing the tab mid-edit mustn't leave it behind.
 */
export function boardToSave(): Board {
  const b = board.value;
  const id = group?.newId;
  const card = id ? b.cards[id] : undefined;
  return id && card && isBlank(card) ? removeItems(b, [id]) : b;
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
  const t = title.trim() || "Untitled";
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
    editing.value = target; // moving between heading and summary of the same card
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

/** Create something and start typing into it, as one undo step. */
function createAndEdit(id: string, create: (b: Board) => Board, target: Omit<EditTarget, "id">, dropIfBlank: boolean) {
  stopEditing();
  group = { start: board.value, newId: dropIfBlank ? id : undefined };
  board.value = create(board.value);
  selection.value = new Set([id]);
  editing.value = { id, ...target };
  syncHistory();
}

// ---------- Actions ----------

export function newScratchCard(at: Point): CardId {
  const id = newId("card");
  createAndEdit(id, (b) => addScratchCard(b, id, at), { field: "heading" }, true);
  return id;
}

/** Where new timeline items go: after (or before) the selected timeline items, else at the end. */
function insertionIndex(after: boolean) {
  const b = board.value;
  const indexes = [...selection.value].map((id) => timelineIndex(b, id)).filter((i) => i >= 0);
  if (indexes.length === 0) return b.timeline.length;
  return after ? Math.max(...indexes) + 1 : Math.min(...indexes);
}

/** New scene at a timeline position; by default after the selected timeline item, or at the end. */
export function newTimelineCard(index = insertionIndex(true)): CardId {
  const id = newId("card");
  createAndEdit(id, (b) => addTimelineCard(b, id, index), { field: "heading" }, true);
  return id;
}

/** New section (act break) before the selected timeline item, or at the end. */
export function newActBreak(): string {
  const index = insertionIndex(false);
  const id = newId("divider");
  createAndEdit(id, (b) => addDivider(b, id, index, "New section"), { field: "label", selectAll: true }, false);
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

/** Just after the last selected timeline item; null if nothing in the timeline is selected. */
export function afterSelectedInTimeline(): number | null {
  const b = board.value;
  const indexes = [...selection.value].map((id) => timelineIndex(b, id)).filter((i) => i >= 0);
  return indexes.length ? Math.max(...indexes) + 1 : null;
}

export function colorSelection(color: ColorName | null) {
  const ids = selection.value;
  change((b) => setColor(b, ids, color));
}
