// The open board file: new, open, reopen, autosave, Save As, and what to do
// when saving can't go ahead (file changed elsewhere, permission, errors).
//
// Uses Chrome's File System Access API, which works for a page opened from
// disk (see SCOPE.md, "File-saving test").

import { batch, effect, signal, untracked } from "@preact/signals";
import type { Board } from "./model";
import { board, camera, loadBoard, replaceBoard, split } from "./store";
import {
  BoardFileError,
  DEFAULT_VIEW,
  FILE_EXTENSION,
  emptyBoard,
  parseBoardFile,
  serialize,
  titleFromFileName,
  type SavedView,
} from "./fileFormat";
import { kvDelete, kvGet, kvSet } from "./idb";
import { APP_NAME } from "./appName";

/** Autosave waits this long after the last change. */
export const SAVE_DELAY = 800;

const PICKER_ID = "scene-cards";
const FILE_TYPES: FilePickerAcceptType[] = [{ description: `${APP_NAME} board`, accept: { "application/json": [FILE_EXTENSION] } }];

// ---------- What the UI shows ----------

export const screen = signal<"start" | "board">("start");

/** Name of the open board's file; null on the start screen. */
export const fileName = signal<string | null>(null);

export type SaveState = "saved" | "pending" | "saving" | "stopped";
export const saveState = signal<SaveState>("saved");

const AUTO_SAVE_KEY = "scene-cards.autosave";

/** Whether changes write themselves to the file. On unless turned off; remembered in this browser. */
export const autoSave = signal(readAutoSave());

function readAutoSave() {
  try {
    return localStorage.getItem(AUTO_SAVE_KEY) !== "off";
  } catch {
    return true; // no storage here: the default
  }
}

export function setAutoSave(on: boolean) {
  autoSave.value = on;
  try {
    localStorage.setItem(AUTO_SAVE_KEY, on ? "on" : "off");
  } catch {
    // Not remembered next time; it still applies now.
  }
}

export type ProblemKind = "conflict" | "unreadable" | "permission" | "missing" | "error";
/** Something stopping autosave. Shown in a banner with ways out; autosave waits until it's dealt with. */
export const problem = signal<{ kind: ProblemKind; message: string } | null>(null);

/** A passing message, e.g. a file that couldn't be opened. Dismissable. */
export const notice = signal<string | null>(null);

export interface Recent {
  handle: FileSystemFileHandle;
  name: string;
  title: string;
}
/** The last board opened, for the Reopen button. */
export const recent = signal<Recent | null>(null);

export const canUseFiles = typeof window !== "undefined" && "showSaveFilePicker" in window && "showOpenFilePicker" in window;

// ---------- The open file ----------

let handle: FileSystemFileHandle | null = null;
/** The file's lastModified as of our last read or write: anything else means someone else wrote it. */
let lastModified = 0;
/** What the file holds, as far as we know. */
let savedBoard: Board | null = null;
let savedView: SavedView = DEFAULT_VIEW;
let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> | null = null;
/** The board as it was when you last agreed to leave it with changes not saved: trying again doesn't ask twice. */
let agreedToLose: Board | null = null;

const currentView = (): SavedView => ({ split: split.value, pan: camera.value.pan, zoom: camera.value.zoom });
const sameView = (a: SavedView, b: SavedView) => a.split === b.split && a.zoom === b.zoom && a.pan.x === b.pan.x && a.pan.y === b.pan.y;
const needsSave = () => board.value !== savedBoard || !sameView(currentView(), savedView);

/** True if closing now would lose changes to the board's content. */
export function hasUnsavedChanges() {
  return screen.value === "board" && handle !== null && board.value !== savedBoard;
}

function applyView(v: SavedView) {
  split.value = v.split;
  camera.value = { pan: v.pan, zoom: v.zoom };
}

function stop(kind: ProblemKind, message: string) {
  clearTimeout(timer);
  problem.value = { kind, message };
  saveState.value = "stopped";
}

const errorName = (e: unknown) => (e instanceof DOMException || e instanceof Error ? e.name : "");
const errorText = (e: unknown) => (e instanceof Error || e instanceof DOMException ? e.message : String(e));

/** Autosave stopped because a write failed: say why, in words. */
function writeFailed(e: unknown) {
  const name = fileName.value ?? "the file";
  const kind = errorName(e);
  if (kind === "NotAllowedError" || kind === "SecurityError") {
    stop("permission", `Chrome isn't letting ${APP_NAME} save to ${name}.`);
  } else if (kind === "NotFoundError") {
    stop("missing", `${name} has been moved, renamed or deleted, so changes can't be saved to it.`);
  } else {
    stop("error", `Couldn't save to ${name}. ${errorText(e)}`);
  }
}

async function writeTo(h: FileSystemFileHandle, b: Board, view: SavedView) {
  const w = await h.createWritable();
  try {
    await w.write(serialize(b, view));
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    throw e;
  }
}

// ---------- Autosave ----------

function schedule() {
  if (!handle || problem.value) return;
  clearTimeout(timer);
  if (!needsSave()) {
    if (!writing) saveState.value = "saved";
    return;
  }
  if (!autoSave.value) {
    // Waits for Ctrl+S. Only changes to the board count as unsaved: where
    // you've scrolled and zoomed goes with the next save.
    if (!writing) saveState.value = board.value !== savedBoard ? "pending" : "saved";
    return;
  }
  saveState.value = "pending";
  timer = setTimeout(() => void save(), SAVE_DELAY);
}

/** Write any changes to the file now. Resolves once it's written (or stopped by a problem). */
export async function save(): Promise<void> {
  clearTimeout(timer);
  if (writing) {
    await writing;
    return save();
  }
  const h = handle;
  if (!h || problem.value) return;
  if (!needsSave()) {
    saveState.value = "saved";
    return;
  }
  const b = board.value;
  const view = currentView();
  // With Auto save off, a change of view alone never counted as unsaved, so
  // writing it shouldn't show as saving either.
  if (autoSave.value || b !== savedBoard) saveState.value = "saving";
  writing = (async () => {
    try {
      const onDisk = await h.getFile();
      if (onDisk.lastModified !== lastModified) {
        if (h === handle) stop("conflict", `${h.name} was changed outside ${APP_NAME} since it was last saved here.`);
        return;
      }
      await writeTo(h, b, view);
      const after = await h.getFile();
      if (h !== handle) return;
      lastModified = after.lastModified;
      savedBoard = b;
      savedView = view;
    } catch (e) {
      if (h === handle) writeFailed(e);
    }
  })();
  try {
    await writing;
  } finally {
    writing = null;
  }
  if (h === handle) schedule(); // anything changed while writing
}

effect(() => {
  // Any change to the board or the view (re)starts the countdown, and
  // turning Auto save back on saves what's waiting.
  void board.value;
  void split.value;
  void camera.value;
  void autoSave.value;
  untracked(schedule);
});

/** Resolves once no write is in progress. */
export async function idle() {
  while (writing) await writing;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (!hasUnsavedChanges()) return;
    if (autoSave.value) void save();
    e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (autoSave.value) void save();
    } else void checkOutside();
  });
  window.addEventListener("focus", () => void checkOutside());
}

/**
 * Coming back to the page: has the file been changed elsewhere (another tab,
 * another program)? With nothing unsaved here, take the file's version
 * quietly; otherwise ask.
 */
export async function checkOutside() {
  const h = handle;
  if (!h || problem.value || writing) return;
  let file: File;
  try {
    file = await h.getFile();
  } catch (e) {
    if (h === handle) writeFailed(e);
    return;
  }
  if (h !== handle || file.lastModified === lastModified || writing) return;
  if (board.value !== savedBoard) {
    stop("conflict", `${h.name} was changed outside ${APP_NAME}, and you have changes here that aren't saved yet.`);
    return;
  }
  await takeFileVersion(h, file);
}

/** Replace the board with what's in the file now (undoable). */
async function takeFileVersion(h: FileSystemFileHandle, file: File) {
  let parsed;
  try {
    parsed = parseBoardFile(await file.text());
  } catch (e) {
    if (h === handle) stop("unreadable", `${h.name} was changed outside ${APP_NAME} and can't be read any more. ${errorText(e)}`);
    return;
  }
  if (h !== handle) return;
  clearTimeout(timer);
  lastModified = file.lastModified;
  // Keep looking where you were looking; the view gets saved with the next change.
  savedView = currentView();
  if (JSON.stringify(parsed.board) === JSON.stringify(board.value)) {
    savedBoard = board.value; // only the view changed out there: nothing to undo
  } else {
    savedBoard = parsed.board;
    replaceBoard(parsed.board);
  }
  problem.value = null;
  schedule();
}

// ---------- Ways out of a problem ----------

/** Conflict: load the file's version instead of yours. Ctrl+Z gets yours back. */
export async function loadFileVersion() {
  const h = handle;
  if (!h) return;
  try {
    await takeFileVersion(h, await h.getFile());
  } catch (e) {
    writeFailed(e);
  }
}

/** Conflict: overwrite the file with what's here. */
export async function keepMine() {
  const h = handle;
  if (!h) return;
  try {
    lastModified = (await h.getFile()).lastModified;
  } catch (e) {
    return writeFailed(e);
  }
  savedBoard = null; // write even if nothing changed here
  problem.value = null;
  await save();
}

/** Permission: ask Chrome again (must come from a click). */
export async function allowSaving() {
  const h = handle;
  if (!h) return;
  let state: PermissionState = "denied";
  try {
    state = await h.requestPermission({ mode: "readwrite" });
  } catch {
    // Treated as refused.
  }
  if (state !== "granted") return;
  problem.value = null;
  if (autoSave.value) await save();
  else schedule(); // with Auto save off, changes still wait for Ctrl+S
}

/** Any other error: try the same file again. */
export async function retrySave() {
  problem.value = null;
  await save();
}

// ---------- Opening and creating ----------

/** Run a file picker; null if the user cancelled it. */
async function pick<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    if (errorName(e) === "AbortError") return null;
    notice.value = `Chrome couldn't show the file dialog. ${errorText(e)}`;
    return null;
  }
}

/**
 * Before leaving this board: finish saving, or check it's OK to lose changes
 * that can't be saved, or (with Auto save off) haven't been.
 */
async function readyToLeave(): Promise<boolean> {
  if (screen.value !== "board") return true;
  if (handle && !problem.value) {
    if (!autoSave.value) {
      await idle(); // a Ctrl+S still being written
    } else {
      await save();
      if (!problem.value) return true;
    }
  }
  if (!hasUnsavedChanges() || board.value === agreedToLose) return true;
  const msg =
    problem.value || autoSave.value
      ? `Your latest changes to ${fileName.value} couldn't be saved and will be lost. Continue anyway?`
      : `Your changes to ${fileName.value} aren't saved (Auto save is off) and will be lost. Continue anyway?`;
  const ok = typeof confirm === "function" ? confirm(msg) : true;
  if (ok) agreedToLose = board.value;
  return ok;
}

/**
 * Chrome shows a file dialog only shortly after a click or key press, and a
 * slow answer to readyToLeave's question uses that time up. Then say so
 * rather than fail; trying again doesn't ask the question again.
 */
function clickStillCounts(): boolean {
  if (navigator.userActivation?.isActive !== false) return true;
  notice.value = "Chrome only shows the file dialog straight after a click, so it didn't this time. Try again: you won't be asked about your changes again.";
  return false;
}

async function adopt(h: FileSystemFileHandle, b: Board, view: SavedView, modified: number) {
  clearTimeout(timer);
  if (writing) await writing;
  handle = h;
  lastModified = modified;
  savedBoard = b;
  savedView = view;
  agreedToLose = null;
  batch(() => {
    loadBoard(b);
    applyView(view);
    fileName.value = h.name;
    problem.value = null;
    notice.value = null;
    saveState.value = "saved";
    screen.value = "board";
  });
  await remember(h, b.title);
}

async function remember(h: FileSystemFileHandle, title: string) {
  const r: Recent = { handle: h, name: h.name, title };
  recent.value = r;
  await kvSet("last", r);
}

async function forget() {
  recent.value = null;
  await kvDelete("last");
}

/** Open a board file already chosen. False (with a notice) if it couldn't be. */
export async function openHandle(h: FileSystemFileHandle): Promise<boolean> {
  let b: Board;
  let view: SavedView;
  let file: File;
  try {
    file = await h.getFile();
    const text = await file.text();
    // An empty file (say, a new board whose first save never happened) is an empty board.
    ({ board: b, view } = text.trim() === "" ? { board: emptyBoard(titleFromFileName(h.name)), view: DEFAULT_VIEW } : parseBoardFile(text));
  } catch (e) {
    if (errorName(e) === "NotFoundError") {
      notice.value = `Couldn't find ${h.name}. It may have been moved, renamed or deleted.`;
      if (recent.value?.handle === h) await forget();
    } else {
      notice.value = e instanceof BoardFileError ? `Couldn't open ${h.name}. ${e.message}` : `Couldn't open ${h.name}. ${errorText(e)}`;
    }
    return false;
  }
  await adopt(h, b, view, file.lastModified);
  // Ask for permission to save now, while the click that opened the file still counts.
  let state: PermissionState = "prompt";
  try {
    state = await h.queryPermission({ mode: "readwrite" });
    if (state !== "granted") state = await h.requestPermission({ mode: "readwrite" });
  } catch {
    // Left as not granted.
  }
  if (state !== "granted" && h === handle) stop("permission", `${APP_NAME} needs your permission to save changes to ${h.name}.`);
  return true;
}

/** Start a new, empty board in a file chosen first. */
export async function newBoard() {
  if (!(await readyToLeave()) || !clickStillCounts()) return;
  const h = await pick(() =>
    window.showSaveFilePicker({ suggestedName: `Untitled${FILE_EXTENSION}`, types: FILE_TYPES, startIn: "documents", id: PICKER_ID }),
  );
  if (h) await createIn(h);
}

/** Write a new empty board into a file and open it. */
export async function createIn(h: FileSystemFileHandle) {
  const b = emptyBoard(titleFromFileName(h.name));
  try {
    await writeTo(h, b, DEFAULT_VIEW);
    await adopt(h, b, DEFAULT_VIEW, (await h.getFile()).lastModified);
  } catch (e) {
    notice.value = `Couldn't create ${h.name}. ${errorText(e)}`;
  }
}

export async function openBoard() {
  if (!(await readyToLeave()) || !clickStillCounts()) return;
  const picked = await pick(() => window.showOpenFilePicker({ types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
  if (picked?.[0]) await openHandle(picked[0]);
}

/** Reopen the last board. Its click is also what Chrome needs to ask for permission. */
export async function reopen() {
  const r = recent.value;
  if (!r) return;
  let state: PermissionState = "denied";
  try {
    state = await r.handle.queryPermission({ mode: "readwrite" });
    if (state !== "granted") state = await r.handle.requestPermission({ mode: "readwrite" });
  } catch {
    // Treated as refused.
  }
  if (state !== "granted") {
    notice.value = `Chrome didn't give ${APP_NAME} permission to edit ${r.name}. Click Reopen to be asked again.`;
    return;
  }
  await openHandle(r.handle);
}

/** Write the board to a new file and carry on in that one. The old file stays as it was last saved. */
export async function saveAs() {
  const suggestedName = fileName.value ?? `${board.value.title}${FILE_EXTENSION}`;
  const h = await pick(() => window.showSaveFilePicker({ suggestedName, types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
  if (h) await saveAsHandle(h);
}

export async function saveAsHandle(h: FileSystemFileHandle) {
  const b = board.value;
  const view = currentView();
  try {
    await writeTo(h, b, view);
    const modified = (await h.getFile()).lastModified;
    clearTimeout(timer);
    if (writing) await writing;
    handle = h;
    lastModified = modified;
    savedBoard = b;
    savedView = view;
    batch(() => {
      fileName.value = h.name;
      problem.value = null;
      notice.value = null;
    });
    await remember(h, b.title);
    schedule(); // anything changed during the dialog
  } catch (e) {
    notice.value = `Couldn't save to ${h.name}. ${errorText(e)}`;
  }
}

/** Back to the start screen, once the board is saved. */
export async function closeBoard() {
  if (!(await readyToLeave())) return;
  clearTimeout(timer);
  handle = null;
  savedBoard = null;
  batch(() => {
    fileName.value = null;
    problem.value = null;
    notice.value = null;
    screen.value = "start";
  });
}

/** On page load: the start screen, offering to reopen the last board. */
export async function startUp() {
  const r = await kvGet<Recent>("last");
  if (r?.handle) recent.value = r;
}
