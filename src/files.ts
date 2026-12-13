// The open board file: new, open, reopen, autosave, Save As, and what to do
// when saving can't go ahead (file changed elsewhere, permission, errors).
//
// Where the browser can (Chrome, Edge and other Chromium browsers), a board
// is a file on disk, saved straight into with the File System Access API,
// which works for a page opened from disk too (see SCOPE.md, "File-saving
// test"). Elsewhere (Firefox, Safari), boards are kept in the browser (see
// browserBoards.ts): Open board… brings a file in and Download a copy takes
// one out. Both kinds look the same to the code below.

import { batch, effect, signal, untracked } from "@preact/signals";
import type { Board } from "./model";
import { board, camera, loadBoard, replaceBoard, split } from "./store";
import {
  BoardFileError,
  DEFAULT_VIEW,
  FILE_EXTENSION,
  emptyBoard,
  fileNameFromTitle,
  parseBoardFile,
  serialize,
  titleFromFileName,
  type SavedView,
} from "./fileFormat";
import { kvDelete, kvGet, kvSet } from "./idb";
import {
  BrowserBoard,
  askToKeepStorage,
  chooseFile,
  createBrowserBoard,
  download,
  findBrowserBoard,
  listBrowserBoards,
  removeBrowserBoard,
  unusedTitle,
  type BrowserBoardInfo,
} from "./browserBoards";
import { titleEditing } from "./dialogs";
import { APP_NAME } from "./appName";

/** A board's file on disk, or a board kept in the browser. */
type BoardHandle = FileSystemFileHandle | BrowserBoard;

const inBrowser = (h: BoardHandle | null): h is BrowserBoard => h instanceof BrowserBoard;
/** Where a change the app didn't make came from. */
const elsewhere = (h: BoardHandle) => (inBrowser(h) ? "in another tab" : `outside ${APP_NAME}`);
/** The open board, by name: its file's, or (kept in the browser) its title here, which another tab may have changed. */
const nameOf = (h: BoardHandle) => (inBrowser(h) ? board.value.title : h.name);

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
  handle: BoardHandle;
  name: string;
  title: string;
}
/** The last board opened, for the Reopen button. */
export const recent = signal<Recent | null>(null);

/** What's remembered of the last board: a file's handle, or which board kept in the browser. */
type StoredRecent = { handle?: FileSystemFileHandle; browser?: string; name: string; title: string };

/** This browser can save straight into a file on disk (Chrome, Edge...). */
export const savesToDisk = typeof window !== "undefined" && "showSaveFilePicker" in window && "showOpenFilePicker" in window;

/** This browser can't (Firefox, Safari...): boards are kept in it instead. */
export const keptInBrowser = typeof window !== "undefined" && !savesToDisk;

/** Boards kept in this browser, for the start screen; the last one opened is left out (it's Reopen). */
export const browserBoards = signal<BrowserBoardInfo[]>([]);

// ---------- The open file ----------

let handle: BoardHandle | null = null;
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
  const kind = errorName(e);
  if (inBrowser(handle)) {
    const title = board.value.title;
    if (kind === "NotFoundError") stop("missing", `${title} has been removed from this browser (in another tab), so changes can't be kept.`);
    else if (kind === "QuotaExceededError") stop("error", `Couldn't keep ${title}: this browser's storage for ${APP_NAME} is full.`);
    else stop("error", `Couldn't keep ${title} in this browser. ${errorText(e)}`);
    return;
  }
  const name = fileName.value ?? "the file";
  if (kind === "NotAllowedError" || kind === "SecurityError") {
    stop("permission", `The browser isn't letting ${APP_NAME} save to ${name}.`);
  } else if (kind === "NotFoundError") {
    stop("missing", `${name} has been moved, renamed or deleted, so changes can't be saved to it.`);
  } else {
    stop("error", `Couldn't save to ${name}. ${errorText(e)}`);
  }
}

async function writeTo(h: BoardHandle, b: Board, view: SavedView) {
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
        if (h === handle) stop("conflict", `${nameOf(h)} was changed ${elsewhere(h)} since it was last saved here.`);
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
    stop("conflict", `${nameOf(h)} was changed ${elsewhere(h)}, and you have changes here that aren't saved yet.`);
    return;
  }
  await takeFileVersion(h, file);
}

/** Replace the board with what's in the file now (undoable). */
async function takeFileVersion(h: BoardHandle, file: File) {
  let parsed;
  try {
    parsed = parseBoardFile(await file.text());
  } catch (e) {
    if (h === handle) stop("unreadable", `${nameOf(h)} was changed ${elsewhere(h)} and can't be read any more. ${errorText(e)}`);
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

/** Permission: ask the browser again (must come from a click). */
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
    notice.value = `The browser couldn't show the file dialog. ${errorText(e)}`;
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
  const name = inBrowser(handle) ? board.value.title : fileName.value;
  const msg =
    problem.value || autoSave.value
      ? `Your latest changes to ${name} couldn't be saved and will be lost. Continue anyway?`
      : `Your changes to ${name} aren't saved (Auto save is off) and will be lost. Continue anyway?`;
  const ok = typeof confirm === "function" ? confirm(msg) : true;
  if (ok) agreedToLose = board.value;
  return ok;
}

/**
 * Browsers show a file dialog only shortly after a click or key press, and a
 * slow answer to readyToLeave's question uses that time up. Then say so
 * rather than fail; trying again doesn't ask the question again.
 */
function clickStillCounts(): boolean {
  if (navigator.userActivation?.isActive !== false) return true;
  notice.value = "The browser only shows the file dialog straight after a click, so it didn't this time. Try again: you won't be asked about your changes again.";
  return false;
}

async function adopt(h: BoardHandle, b: Board, view: SavedView, modified: number) {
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
    titleEditing.value = false;
  });
  await remember(h, b.title);
}

async function remember(h: BoardHandle, title: string) {
  recent.value = { handle: h, name: h.name, title };
  const stored: StoredRecent = inBrowser(h) ? { browser: h.id, name: h.name, title } : { handle: h, name: h.name, title };
  await kvSet("last", stored);
}

async function forget() {
  recent.value = null;
  await kvDelete("last");
}

/** Open a board file already chosen. False (with a notice) if it couldn't be. */
export async function openHandle(h: BoardHandle): Promise<boolean> {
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
      notice.value = inBrowser(h)
        ? `${h.name} is no longer kept in this browser.`
        : `Couldn't find ${h.name}. It may have been moved, renamed or deleted.`;
      if (recent.value?.handle === h) await forget();
      if (inBrowser(h)) await refreshBrowserBoards();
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

/** Start a new, empty board: in a file chosen first, or kept in this browser. */
export async function newBoard() {
  if (keptInBrowser) {
    if (await readyToLeave()) await newBrowserBoard();
    return;
  }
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

/** A new board kept in this browser, "Untitled" (or "Untitled 2"...), with its title ready to retype. */
async function newBrowserBoard() {
  try {
    const taken = (await listBrowserBoards()).map((b) => b.title);
    const b = emptyBoard(unusedTitle("Untitled", taken));
    const h = await createBrowserBoard(serialize(b, DEFAULT_VIEW));
    await adopt(h, b, DEFAULT_VIEW, (await h.getFile()).lastModified);
  } catch (e) {
    notice.value = `Couldn't start a new board in this browser. ${errorText(e)}`;
    return;
  }
  // Name it now, as the file dialog would have.
  titleEditing.value = true;
  void askToKeepStorage();
}

export async function openBoard() {
  if (!(await readyToLeave()) || !clickStillCounts()) return;
  if (keptInBrowser) {
    const file = await chooseFile();
    if (file) await openCopy(file);
    return;
  }
  const picked = await pick(() => window.showOpenFilePicker({ types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
  if (picked?.[0]) await openHandle(picked[0]);
}

/**
 * Keep a copy of a board file in this browser and open that. The file
 * itself isn't changed. Opening a file that's already kept here, unchanged,
 * opens the copy already kept rather than adding another.
 */
export async function openCopy(file: File) {
  let text: string;
  try {
    text = await file.text();
    if (text.trim() === "") text = serialize(emptyBoard(titleFromFileName(file.name)), DEFAULT_VIEW);
    else parseBoardFile(text); // only boards are kept
  } catch (e) {
    notice.value = e instanceof BoardFileError ? `Couldn't open ${file.name}. ${e.message}` : `Couldn't open ${file.name}. ${errorText(e)}`;
    return;
  }
  let h: BrowserBoard;
  try {
    h = (await findBrowserBoard(text)) ?? (await createBrowserBoard(text));
  } catch (e) {
    notice.value = `Couldn't keep ${file.name} in this browser. ${errorText(e)}`;
    return;
  }
  if (await openHandle(h)) void askToKeepStorage();
}

/** Reopen the last board. Its click is also what the browser needs to ask for permission. */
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
    notice.value = `The browser didn't give ${APP_NAME} permission to edit ${r.name}. Click Reopen to be asked again.`;
    return;
  }
  await openHandle(r.handle);
}

/**
 * Write the board to a new file and carry on in that one. The old file stays
 * as it was last saved. For a board kept in this browser: download a copy.
 */
export async function saveAs() {
  if (inBrowser(handle)) return downloadCopy();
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

/** Save the board as it is now as a file, the browser's usual way (into Downloads). It carries on being kept here. */
export function downloadCopy() {
  download(fileNameFromTitle(board.value.title), serialize(board.value, currentView()));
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
  if (keptInBrowser) await refreshBrowserBoards();
}

// ---------- Boards kept in this browser, on the start screen ----------

const recentBrowserId = () => {
  const h = recent.value?.handle ?? null;
  return inBrowser(h) ? h.id : undefined;
};

/** Read the list again. Reopen offers the board opened last (else the one changed last); the list has the rest. */
async function refreshBrowserBoards(lastId = recentBrowserId()) {
  let all: BrowserBoardInfo[];
  try {
    all = await listBrowserBoards();
  } catch (e) {
    notice.value = `This browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    all = [];
  }
  const last = all.find((b) => b.id === lastId) ?? all[0];
  recent.value = last ? { handle: new BrowserBoard(last.id, last.title), name: last.title, title: last.title } : null;
  browserBoards.value = all.filter((b) => b !== last);
}

/** Open one of the boards listed on the start screen. */
export async function openKept(info: BrowserBoardInfo) {
  await openHandle(new BrowserBoard(info.id, info.title));
}

/** Remove a board kept in this browser, once you've said so. */
export async function removeKept(info: BrowserBoardInfo) {
  const ok = confirm(
    `Remove “${info.title}” from this browser? This can't be undone. To keep a copy, open it and use File → Download a copy first.`,
  );
  if (!ok) return;
  try {
    await removeBrowserBoard(info.id);
  } catch (e) {
    notice.value = `Couldn't remove ${info.title}. ${errorText(e)}`;
  }
  await refreshBrowserBoards();
}

/** On page load: the start screen, offering to reopen the last board. */
export async function startUp() {
  const r = await kvGet<StoredRecent>("last");
  if (keptInBrowser) await refreshBrowserBoards(r?.browser);
  else if (r?.handle) recent.value = { handle: r.handle, name: r.name, title: r.title };
}
