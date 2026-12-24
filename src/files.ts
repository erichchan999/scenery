// The open board: opening, creating and saving it, and what to do when
// saving can't go ahead (changed elsewhere, no permission, errors).
//
// Every board is kept in the browser (browserBoards.ts) a moment after each
// change, so closing the tab never loses work. Where the browser can write
// into files on disk (Chromium's File System Access API, which works for a
// page opened from disk too), a board can also have a file, kept up to date
// live by Auto save or by Ctrl+S. Elsewhere (Firefox, Safari), Open board…
// keeps a copy of a file and Ctrl+S downloads one.

import { batch, effect, signal, untracked } from "@preact/signals";
import { UNTITLED, type Board } from "./model";
import { arrangeTabs, board, camera, draftId, groups, lastView, loadBoard, replaceBoard, scriptZoom, sideSplit, split, tab, timelineZoom } from "./store";
import {
  DEFAULT_VIEW,
  FILE_EXTENSION,
  FILE_TYPE,
  emptyBoard,
  fileNameFromTitle,
  loadBoardFile,
  parseBoardFile,
  serialize,
  type BoardFile,
  type SavedView,
} from "./fileFormat";
import { kvGet, kvSet } from "./idb";
import {
  askToKeepStorage,
  chooseFile,
  createKept,
  download,
  findKeptByFile,
  findKeptByText,
  listKept,
  readKept,
  releaseFile,
  removeKept,
  unusedTitle,
  writeKept,
  type Kept,
  type KeptFields,
  type KeptInfo,
} from "./browserBoards";
import { ask, finishTitle, titleEditing } from "./dialogs";
import { APP_NAME } from "./appName";
import { sameGroups } from "./tabs";
import { recall, remember } from "./prefs";

/** Autosave waits this long after the last change. */
export const SAVE_DELAY = 800;

// The app's old name, kept so the file dialogs still open in the folder they remember.
const PICKER_ID = "scene-cards";
const FILE_TYPES: FilePickerAcceptType[] = [{ description: `${APP_NAME} project`, accept: { [FILE_TYPE]: [FILE_EXTENSION] } }];

/** This browser can write into files on disk (Chrome, Edge...). */
export const savesToDisk = typeof window !== "undefined" && "showSaveFilePicker" in window && "showOpenFilePicker" in window;

/** This browser can't (Firefox, Safari...): files only come in by Open project… and go out as downloads. */
export const downloadsOnly = typeof window !== "undefined" && !savesToDisk;

// ---------- What the UI shows ----------

export const screen = signal<"start" | "board">("start");

/** Name of the open board's file; null without one, or on the start screen. */
export const fileName = signal<string | null>(null);

/**
 * How the board stands with its file (without one: the last copy saved or
 * downloaded). "saved": it has everything; "pending": changes are waiting
 * for it; "stopped": a problem.
 */
export type SaveState = "saved" | "pending" | "saving" | "stopped";
export const saveState = signal<SaveState>("saved");

/** How the board stands in the browser: "kept" once every change is stored there. */
export type KeepState = "kept" | "pending" | "stopped";
export const keepState = signal<KeepState>("kept");

/** The board has changes its file (or last copy) doesn't. Where you've scrolled and zoomed doesn't count. */
export const changedSinceSave = signal(false);

// The app's old name, kept so the Auto save setting stays as you left it.
const AUTO_SAVE_KEY = "scene-cards.autosave";

/** Whether changes write themselves into the board's file. On unless turned off; remembered in this browser. */
export const autoSave = signal(recall(AUTO_SAVE_KEY) !== "off");

export function setAutoSave(on: boolean) {
  autoSave.value = on;
  remember(AUTO_SAVE_KEY, on ? "on" : "off");
}

export type ProblemKind = "conflict" | "unreadable" | "permission" | "missing" | "error";
/** Where a problem is: the board's file, or its copy in the browser. */
export type ProblemPlace = "file" | "browser";
export interface Problem {
  place: ProblemPlace;
  kind: ProblemKind;
  message: string;
}
/**
 * Something stopping saving, shown in a banner with ways out. A problem with
 * the file stops saving to the file (the browser keeps everything
 * meanwhile); one with the browser's copy stops all saving until it's dealt with.
 */
export const problem = signal<Problem | null>(null);

/** A passing message, e.g. a file that couldn't be opened. Dismissable. */
export const notice = signal<string | null>(null);

/** The id of the last board opened, if it's still kept here: the top of the start screen's list. */
export const lastOpened = signal<string | null>(null);

/** Every board kept in this browser, for the start screen: the last one opened first, then the most recently changed. */
export const keptBoards = signal<KeptInfo[]>([]);

// ---------- The open board ----------

/** What this tab knows about the open board's record in the browser. */
interface BrowserCopy {
  id: string;
  /** The record's `modified` as of this tab's last read or write (null: write whatever is there). */
  modified: number | null;
  /** The board and view the record holds, as far as this tab knows. */
  board: Board | null;
  view: SavedView;
  /** What the record holds about the file (see fileStateFor), so a change to that is kept too. */
  fileState: string;
  problem: Problem | null;
}

/** What this tab knows about the open board's file; without one, about the last copy downloaded. */
interface FileCopy {
  handle: FileSystemFileHandle | null;
  /** The file's lastModified as of this tab's last read or write: anything else means someone else wrote it. */
  modified: number;
  /** The board and view the file holds, as far as this tab knows. */
  board: Board | null;
  view: SavedView;
  problem: Problem | null;
}

const noFile = (): FileCopy => ({ handle: null, modified: 0, board: null, view: DEFAULT_VIEW, problem: null });

/**
 * The open board's record; null on the start screen. Each board opened gets
 * a new one, so an async step that started before can tell (`kept !== open`)
 * and change nothing.
 */
let kept: BrowserCopy | null = null;

/** For after a wait: gives what tells whether the board open by then is still this one. */
export const stillOpen = () => {
  const open = kept;
  return () => kept === open;
};

let file: FileCopy = noFile();

let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> | null = null;
let writingFile = false;
/** The board as it was when you last agreed to leave it with changes not kept: trying again doesn't ask twice. */
let agreedToLose: Board | null = null;

const currentView = (): SavedView => ({
  split: split.value,
  pan: camera.value.pan,
  zoom: camera.value.zoom,
  timelineZoom: timelineZoom.value,
  tab: tab.value,
  groups: groups.value,
  sideSplit: sideSplit.value,
  scriptZoom: scriptZoom.value,
  draft: draftId.value,
});
const sameView = (a: SavedView, b: SavedView) =>
  a.split === b.split &&
  a.zoom === b.zoom &&
  a.pan.x === b.pan.x &&
  a.pan.y === b.pan.y &&
  a.timelineZoom === b.timelineZoom &&
  a.tab === b.tab &&
  sameGroups(a.groups, b.groups) &&
  a.sideSplit === b.sideSplit &&
  a.scriptZoom === b.scriptZoom &&
  a.draft === b.draft;
/** What the record in the browser should hold about the file, with the board as `b`. */
const fileStateFor = (b: Board) => JSON.stringify([file.handle?.name ?? null, file.modified, b === file.board]);

const needsKeep = () =>
  kept !== null && (board.value !== kept.board || !sameView(currentView(), kept.view) || fileStateFor(board.value) !== kept.fileState);
const needsFile = () => file.handle !== null && (board.value !== file.board || !sameView(currentView(), file.view));
const behindFile = () => board.value !== file.board;
/**
 * Another tab changed the board (or left it unreadable): hold everything,
 * the file included, until you choose. Other trouble keeping it in the
 * browser (storage full, say) still lets the file be saved.
 */
const holdAll = () => kept?.problem?.kind === "conflict" || kept?.problem?.kind === "unreadable";

/**
 * True if closing now would lose changes to the board's content: ones not
 * yet kept in the browser (nor written to the board's file).
 */
export function hasUnsavedChanges() {
  if (!kept || board.value === kept.board) return false;
  return !(file.handle !== null && board.value === file.board);
}

function applyView(v: SavedView) {
  split.value = v.split;
  camera.value = { pan: v.pan, zoom: v.zoom };
  timelineZoom.value = v.timelineZoom;
  // Remembered too: a new project opens as this one was left.
  arrangeTabs(v.groups, v.tab);
  sideSplit.value = v.sideSplit;
  scriptZoom.value = v.scriptZoom;
  draftId.value = v.draft;
}

/** Bring the signals the UI shows up to date. */
function showState() {
  const keptProblem = kept?.problem ?? null;
  problem.value = keptProblem ?? file.problem;
  keepState.value = keptProblem ? "stopped" : needsKeep() ? "pending" : "kept";
  changedSinceSave.value = kept !== null && behindFile();
  // Not saving to the file, nor (with a problem in the browser) keeping it there: the dot shows red.
  const fileKeepsUp = file.handle !== null && autoSave.value && !file.problem && !holdAll();
  if (file.problem || (keptProblem && !fileKeepsUp)) saveState.value = "stopped";
  else if (writingFile) saveState.value = "saving";
  // With Auto save on, where you've scrolled is saved too; off, only changes to the board count as waiting.
  else if (file.handle && autoSave.value) saveState.value = needsFile() ? "pending" : "saved";
  else saveState.value = kept !== null && behindFile() ? "pending" : "saved";
}

function stop(place: ProblemPlace, kind: ProblemKind, message: string) {
  const p = { place, kind, message };
  if (place === "file") {
    file.problem = p;
  } else if (kept) {
    kept.problem = p;
    // A clash with another tab holds everything; other trouble keeping it
    // here leaves a pending save to the file to go ahead.
    if (holdAll()) clearTimeout(timer);
  }
  showState();
}

export const errorName = (e: unknown) => (e instanceof Error ? e.name : "");
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Problems reported from more than one place.
const changedInAnotherTab = () => stop("browser", "conflict", `${board.value.title} was changed in another tab since it was last saved here.`);
const removedInAnotherTab = () =>
  stop("browser", "missing", `${board.value.title} has been removed from this browser (in another tab), so changes can't be kept.`);
const changedOutside = (name: string) =>
  stop("file", "conflict", `${name} was changed outside ${APP_NAME}, and you have changes here that aren't saved to it yet.`);
const needsPermission = (name: string) => stop("file", "permission", `${APP_NAME} needs your permission to save changes to ${name}.`);
/** The end of a notice when the browser's storage refused a new or opened board. */
const cantKeep = (e: unknown) => `this browser isn't letting ${APP_NAME} keep projects. ${errorText(e)}`;

/** A write to the file failed: stop saving to it, and say why. */
function fileFailed(e: unknown) {
  const name = file.handle?.name ?? "the file";
  const kind = errorName(e);
  if (kind === "NotAllowedError" || kind === "SecurityError") {
    stop("file", "permission", `The browser isn't letting ${APP_NAME} save to ${name}.`);
  } else if (kind === "NotFoundError") {
    stop("file", "missing", `${name} has been moved, renamed or deleted, so changes can't be saved to it.`);
  } else {
    stop("file", "error", `Couldn't save to ${name}. ${errorText(e)}`);
  }
}

/** Storing the board in the browser failed: stop, and say why. */
function keptFailed(e: unknown) {
  const title = board.value.title;
  const kind = errorName(e);
  if (kind === "ChangedElsewhereError") changedInAnotherTab();
  else if (kind === "NotFoundError") removedInAnotherTab();
  else if (kind === "QuotaExceededError") stop("browser", "error", `Couldn't keep ${title}: this browser's storage for ${APP_NAME} is full.`);
  else stop("browser", "error", `Couldn't keep ${title} in this browser. ${errorText(e)}`);
}

/** Write `data` as all that's in a file, or, if that goes wrong, leave the file as it is. */
async function writeTo(h: FileSystemFileHandle, data: string | Uint8Array) {
  const w = await h.createWritable();
  try {
    await w.write(data as FileSystemWriteChunkType);
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    throw e;
  }
}

// ---------- Saving ----------

function schedule() {
  if (!kept) return;
  clearTimeout(timer);
  showState();
  if (holdAll()) return;
  const toFile = autoSave.value && !file.problem && needsFile();
  if (toFile || (!kept.problem && needsKeep())) timer = setTimeout(() => void save(), SAVE_DELAY);
}

/**
 * Store any changes now: in the browser, and in the board's file too if
 * `toFile` (Auto save on, or Ctrl+S). Resolves once they're written, or
 * stopped by a problem.
 */
export async function save(toFile: boolean = autoSave.value): Promise<void> {
  clearTimeout(timer);
  if (writing) {
    await writing;
    return save(toFile);
  }
  const open = kept;
  if (!open || holdAll()) return;
  const b = board.value;
  const view = currentView();
  writing = (async () => {
    if (toFile && file.handle && !file.problem && needsFile() && !(await anotherTabWasFirst(open))) await writeFile(open, b, view);
    if (kept === open && !open.problem) await keep(open, b, view);
  })();
  try {
    await writing;
  } finally {
    writing = null;
  }
  if (kept === open) schedule(); // anything changed while writing
}

/**
 * Before writing the file: has another tab changed the board since this one
 * last kept it? Then stop, with the choice, rather than write this tab's
 * version over the file first. (Keeping it would find out too, but after.)
 */
async function anotherTabWasFirst(open: BrowserCopy): Promise<boolean> {
  if (open.modified === null || open.problem) return false;
  let k: Kept | undefined;
  try {
    k = await readKept(open.id);
  } catch {
    return false; // storage trouble: keeping it says so
  }
  if (kept !== open || !k || k.modified === open.modified) return false;
  changedInAnotherTab();
  return true;
}

async function writeFile(open: BrowserCopy, b: Board, view: SavedView) {
  const f = file.handle!;
  // With Auto save off, a change of view alone never counted as unsaved, so
  // writing it shouldn't show as saving either.
  if (autoSave.value || b !== file.board) {
    writingFile = true;
    saveState.value = "saving";
  }
  try {
    const onDisk = await f.getFile();
    if (onDisk.lastModified !== file.modified) {
      if (kept === open && f === file.handle) stop("file", "conflict", `${f.name} was changed outside ${APP_NAME} since it was last saved here.`);
      return;
    }
    await writeTo(f, serialize(b, view));
    const after = await f.getFile();
    if (kept !== open || f !== file.handle) return;
    file.modified = after.lastModified;
    file.board = b;
    file.view = view;
  } catch (e) {
    if (kept === open && f === file.handle) fileFailed(e);
  } finally {
    writingFile = false;
  }
}

/** Store the board in the browser, with what's known about its file, unless another tab changed it meanwhile. */
async function keep(open: BrowserCopy, b: Board, view: SavedView) {
  const fileState = fileStateFor(b);
  if (b === open.board && sameView(view, open.view) && fileState === open.fileState) return;
  const fields: KeptFields = { id: open.id, title: b.title, text: serialize(b, view), fileModified: file.modified, inFile: b === file.board };
  if (file.handle) fields.file = file.handle;
  try {
    const k = await writeKept(fields, open.modified);
    if (kept !== open) return;
    open.modified = k.modified;
    open.board = b;
    open.view = view;
    open.fileState = fileState;
  } catch (e) {
    if (kept === open) keptFailed(e);
  }
}

effect(() => {
  // Any change to the board or the view (re)starts the countdown, and
  // turning Auto save back on saves what's waiting.
  void board.value;
  void split.value;
  void camera.value;
  void timelineZoom.value;
  void tab.value;
  void groups.value;
  void sideSplit.value;
  void scriptZoom.value;
  void draftId.value;
  void autoSave.value;
  untracked(schedule);
});

/** Resolves once no write is in progress. */
export async function idle() {
  while (writing) await writing;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    finishTitle(); // one still being typed would be lost too
    if (!hasUnsavedChanges()) return;
    void save();
    e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void save();
    else void checkOutside();
  });
  window.addEventListener("focus", () => void checkOutside());
}

/**
 * Coming back to the page: has the board been changed elsewhere, in another
 * tab (its copy in the browser) or outside the app (its file)? With nothing
 * unsaved here, take that version quietly; otherwise ask.
 */
export async function checkOutside() {
  const open = kept;
  // (Not while a file's being chosen: if it's the board's own, the Save dialog has emptied it.)
  if (!open || writing || picking) return;
  if (!open.problem) {
    // A save that starts and finishes during the read makes what was read out of date.
    const known = open.modified;
    let k: Kept | undefined;
    try {
      k = await readKept(open.id);
    } catch {
      return; // storage trouble: the next save says so
    }
    if (kept !== open || writing || open.problem || open.modified !== known) return;
    if (!k) return removedInAnotherTab();
    if (k.modified !== open.modified) {
      if (board.value !== open.board) {
        stop("browser", "conflict", `${board.value.title} was changed in another tab, and you have changes here that aren't kept yet.`);
      } else {
        takeKeptVersion(open, k);
      }
      return;
    }
  }
  const f = file.handle;
  if (!f || file.problem || holdAll()) return;
  const known = file.modified;
  let onDisk: File;
  try {
    onDisk = await f.getFile();
  } catch (e) {
    if (kept === open && f === file.handle) fileFailed(e);
    return;
  }
  if (kept !== open || f !== file.handle || writing || file.modified !== known || onDisk.lastModified === file.modified) return;
  if (behindFile()) changedOutside(f.name);
  else await takeFileVersion(open, f, onDisk, true);
}

/** Replace the board with the version another tab kept (undoable), along with what it knew about the file. */
function takeKeptVersion(open: BrowserCopy, k: Kept) {
  let parsed;
  try {
    parsed = parseBoardFile(k.text);
  } catch (e) {
    stop("browser", "unreadable", `${board.value.title} was changed in another tab and can't be read any more. ${errorText(e)}`);
    return;
  }
  clearTimeout(timer);
  // Keep looking where you were looking; the view gets kept with the next change.
  open.modified = k.modified;
  open.view = currentView();
  if (JSON.stringify(parsed.board) !== JSON.stringify(board.value)) replaceBoard(parsed.board);
  open.board = board.value;
  // That tab knew where the file stands; any real trouble with it shows again on the next save.
  file = { handle: k.file ?? null, modified: k.fileModified ?? 0, board: k.inFile ? board.value : null, view: open.view, problem: null };
  open.fileState = fileStateFor(board.value);
  open.problem = null;
  fileName.value = file.handle?.name ?? null;
  schedule();
}

/**
 * Replace the board with what's in the file now (undoable). `unasked`: not
 * if you've changed something while it was read (a big file on a slow drive
 * takes a moment); then it asks after all.
 */
async function takeFileVersion(open: BrowserCopy, f: FileSystemFileHandle, onDisk: File, unasked = false) {
  const known = file.modified;
  let parsed;
  try {
    parsed = parseBoardFile(await onDisk.text());
  } catch (e) {
    if (kept === open && f === file.handle) stop("file", "unreadable", `${f.name} was changed outside ${APP_NAME} and can't be read any more. ${errorText(e)}`);
    return;
  }
  if (kept !== open || f !== file.handle || (unasked && file.modified !== known)) return;
  if (unasked && behindFile()) return changedOutside(f.name);
  clearTimeout(timer);
  file.modified = onDisk.lastModified;
  // Keep looking where you were looking; the view gets saved with the next change.
  file.view = currentView();
  if (JSON.stringify(parsed.board) !== JSON.stringify(board.value)) replaceBoard(parsed.board);
  file.board = board.value; // only the view changed out there: nothing to undo
  file.problem = null;
  schedule(); // keeps the file's version in the browser too
}

// ---------- Ways out of a problem ----------

/** Load the file's version instead of yours (a conflict, or Revert to saved). Ctrl+Z gets yours back. */
export async function loadFileVersion() {
  const open = kept;
  const f = file.handle;
  if (!open || !f) return;
  try {
    await takeFileVersion(open, f, await f.getFile());
  } catch (e) {
    if (kept === open && f === file.handle) fileFailed(e);
  }
}

/** A conflict with the file: overwrite it with what's here. */
export async function keepMine() {
  const f = file.handle;
  if (!f) return;
  let modified: number;
  try {
    modified = (await f.getFile()).lastModified;
  } catch (e) {
    if (f === file.handle) fileFailed(e);
    return;
  }
  if (f !== file.handle) return;
  file.modified = modified;
  file.board = null; // write even if nothing changed here
  file.problem = null;
  await save(true);
}

/** A conflict in the browser: load the version another tab kept instead of yours. Ctrl+Z gets yours back. */
export async function loadOtherTabVersion() {
  const open = kept;
  if (!open) return;
  try {
    const k = await readKept(open.id);
    if (kept !== open) return;
    if (!k) return removedInAnotherTab();
    takeKeptVersion(open, k);
  } catch (e) {
    if (kept === open) keptFailed(e);
  }
}

/** A conflict in the browser, or the board removed in another tab: keep yours. */
export async function keepMineHere() {
  if (!kept) return;
  kept.modified = null; // write whatever is there
  kept.board = null;
  kept.problem = null;
  await save();
}

/** Permission: ask the browser again (must come from a click). */
export async function allowSaving() {
  const f = file.handle;
  if (!f) return;
  if (!(await askToEdit(f)) || f !== file.handle) return;
  file.problem = null;
  if (autoSave.value) await save();
  else schedule(); // with Auto save off, changes still wait for Ctrl+S
}

/** Any other error: try again. */
export async function retrySave() {
  const place = problem.value?.place;
  if (place !== "browser") file.problem = null;
  else if (kept) kept.problem = null;
  await save(place === "file" || autoSave.value);
}

// ---------- Saving to a file ----------

/** A file dialog is up, or on its way: a second click or key press (a double-click's) doesn't ask for another, which the browser would refuse. */
let picking = false;

/** Run a file picker; null if the user cancelled it, or there's one up already. */
async function pick<T>(fn: () => Promise<T>): Promise<T | null> {
  if (picking) return null;
  picking = true;
  try {
    return await fn();
  } catch (e) {
    if (errorName(e) !== "AbortError") notice.value = `The browser couldn't show the file dialog. ${errorText(e)}`;
    return null;
  } finally {
    picking = false;
  }
}

async function askToEdit(f: FileSystemFileHandle): Promise<boolean> {
  try {
    let state = await f.queryPermission({ mode: "readwrite" });
    if (state !== "granted") state = await f.requestPermission({ mode: "readwrite" });
    return state === "granted";
  } catch {
    return false;
  }
}

/**
 * Ctrl+S: save to the board's file now (the first time, choose the file).
 * Where the browser can't write into files, download a copy.
 */
export async function saveNow() {
  if (!kept) return;
  if (!savesToDisk) return downloadCopy();
  await idle(); // the file just chosen may still be being written: that's its file
  if (!file.handle) return saveAs();
  // Pressing Ctrl+S is also a way out of a lost permission (the key press lets
  // the browser ask) or a failed save; other problems wait for the banner.
  if (file.problem?.kind === "permission") await allowSaving();
  else if (file.problem?.kind === "error") file.problem = null;
  await save(true);
}

/**
 * Save to a new file and carry on in that one; the old file stays as it was
 * last saved. Where the browser can't write into files, download a copy.
 */
export async function saveAs() {
  if (!kept) return;
  if (!savesToDisk) return downloadCopy();
  const current = file.handle?.name;
  const suggestedName = current?.toLowerCase().endsWith(FILE_EXTENSION) ? current : fileNameFromTitle(board.value.title);
  const h = await pick(() => window.showSaveFilePicker({ suggestedName, types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
  if (h) await saveAsHandle(h);
}

export async function saveAsHandle(h: FileSystemFileHandle) {
  while (writing) await writing;
  const open = kept;
  if (!open) return;
  const b = board.value;
  const view = currentView();
  // One write at a time, as in `save`. Leaving the board waits for it, so it
  // has its new file when it's opened again.
  writing = (async () => {
    try {
      await writeTo(h, serialize(b, view));
      const modified = (await h.getFile()).lastModified;
      if (kept !== open) return;
      file = { handle: h, modified, board: b, view, problem: null };
      batch(() => {
        fileName.value = h.name;
        notice.value = null;
      });
    } catch (e) {
      notice.value = `Couldn't save to ${h.name}. ${errorText(e)}`;
    }
  })();
  await writing;
  writing = null;
  if (kept !== open || file.handle !== h) return;
  // Written over another board's file? That board doesn't have it any more.
  await releaseFile(h, open.id).catch(() => {});
  await save(); // the browser's copy learns about the file now, not in a moment
}

/** Save the board as it is now as a file, the browser's usual way (into Downloads). It carries on being kept here. */
function downloadCopy() {
  if (!kept) return;
  const b = board.value;
  const view = currentView();
  download(fileNameFromTitle(b.title), serialize(b, view));
  if (!file.handle) {
    file.board = b;
    file.view = view;
    schedule();
  }
}

// ---------- Exporting ----------

/**
 * Save `data` as a file of its own, where you choose; or download it, where
 * the browser can't write into files. The board carries on in the file it has.
 */
export async function exportFile(suggestedName: string, data: string | Uint8Array, type: FilePickerAcceptType) {
  if (!savesToDisk) return download(suggestedName, data);
  const h = await pick(() => window.showSaveFilePicker({ suggestedName, types: [type], startIn: "documents", id: "scenery-export" }));
  if (h) await exportToHandle(h, data);
}

export async function exportToHandle(h: FileSystemFileHandle, data: string | Uint8Array) {
  while (writing) await writing;
  // One write at a time, as in `save`: it may be the board's own file that was chosen.
  writing = writeExport(h, data);
  await writing;
  writing = null;
  schedule(); // anything changed while writing
}

async function writeExport(h: FileSystemFileHandle, data: string | Uint8Array) {
  const own = file;
  try {
    if (own.handle && (await h.isSameEntry(own.handle))) {
      await giveBack(own, h);
      notice.value = `${h.name} is this project's own file, so nothing was exported over it. Export it again under another name.`;
      return;
    }
    await writeTo(h, data);
    // Written over another board's file? That board doesn't have it any more.
    await releaseFile(h).catch(() => {});
  } catch (e) {
    notice.value = `Couldn't export to ${h.name}. ${errorText(e)}`;
  }
}

/** The board's own file, which the Save dialog emptied when it was chosen for something else, gets back what it had. */
async function giveBack(own: FileCopy, h: FileSystemFileHandle) {
  const had = own.board ?? board.value;
  // Till that's written, it has nothing: if it can't be, the next save knows to write it all.
  own.board = null;
  own.modified = (await h.getFile()).lastModified;
  await writeTo(h, serialize(had, own.view));
  own.modified = (await h.getFile()).lastModified;
  own.board = had;
}

// ---------- Opening and creating ----------

/** Store what's waiting, and anything changed while that was being written (on a slow disk, it takes a while). */
async function saveAll() {
  do await save();
  while (kept && !kept.problem && board.value !== kept.board);
}

/**
 * Before leaving this board: store what's waiting (in the browser, and in
 * its file too with Auto save on). Only if the browser couldn't keep it,
 * check it's OK to lose it.
 */
async function readyToLeave(): Promise<boolean> {
  if (!kept) return true;
  await saveAll();
  if (!hasUnsavedChanges() || board.value === agreedToLose) return true;
  const b = board.value;
  const ok = await ask({
    title: "Leave without your latest changes?",
    detail: `They couldn't be kept in this browser: leave ${b.title} now and they're lost.`,
    action: "Leave anyway",
  });
  if (ok) agreedToLose = b;
  return ok;
}

/**
 * Browsers show a file dialog only shortly after a click or key press, and
 * storing the board first can take longer than that (on a slow disk, say).
 * Then say so rather than fail.
 */
function clickStillCounts(): boolean {
  if (typeof navigator === "undefined" || navigator.userActivation?.isActive !== false) return true;
  notice.value = "The browser only shows the file dialog straight after a click, and saving took longer than that. Try again.";
  return false;
}

/**
 * Make `k`, holding `b` and `view`, the open board, in place of `open`: the
 * one that was when this was asked for. False if another has been opened
 * (or that one left) since.
 */
async function adopt(open: BrowserCopy | null, k: Kept, b: Board, view: SavedView): Promise<boolean> {
  await saveAll(); // what's open may have been changed while this one was being read
  if (kept !== open) return false;
  clearTimeout(timer);
  file = { handle: k.file ?? null, modified: k.fileModified ?? 0, board: k.inFile ? b : null, view, problem: null };
  kept = { id: k.id, modified: k.modified, board: b, view, fileState: fileStateFor(b), problem: null };
  agreedToLose = null;
  batch(() => {
    loadBoard(b);
    applyView(view);
    fileName.value = file.handle?.name ?? null;
    notice.value = null;
    screen.value = "board";
    titleEditing.value = false;
    showState();
  });
  lastOpened.value = k.id;
  await kvSet("last", { kept: k.id });
  return true;
}

/**
 * Open a board kept here. One with a file asks for permission to edit the
 * file (this needs the click that opened it), then catches up with it.
 */
async function openKept(k: Kept, { board: b, view }: BoardFile, open = kept) {
  const f = k.file;
  const granted = f ? await askToEdit(f) : true;
  if (!(await adopt(open, k, b, view)) || !f) return;
  if (!granted) needsPermission(f.name);
  else await checkOutside();
}

const tryParse = (text: string) => {
  try {
    return parseBoardFile(text);
  } catch {
    return null;
  }
};

/**
 * Open a board file already chosen (where files can be written): the board
 * kept here for it, or else a new one. False (with a notice) if it couldn't be.
 */
export async function openHandle(h: FileSystemFileHandle): Promise<boolean> {
  const open = kept;
  const known = await findKeptByFile(h).catch(() => null); // can't look: open it afresh
  const keptVersion = known && tryParse(known.text);
  if (known && keptVersion) {
    await openKept(known, keptVersion, open);
    return true;
  }

  let loaded: BoardFile;
  let onDisk: File;
  try {
    onDisk = await h.getFile();
    loaded = loadBoardFile(await onDisk.text(), h.name);
  } catch (e) {
    if (errorName(e) === "NotFoundError") notice.value = `Couldn't find ${h.name}. It may have been moved, renamed or deleted.`;
    else notice.value = `Couldn't open ${h.name}. ${errorText(e)}`;
    return false;
  }
  const { board: b, view } = loaded;
  let k: Kept;
  try {
    const fields = { title: b.title, text: serialize(b, view), file: h, fileModified: onDisk.lastModified, inFile: true };
    // A board kept here for this file that can't be read any more is replaced by the file.
    k = known ? await writeKept({ id: known.id, ...fields }, null) : await createKept(fields);
  } catch (e) {
    notice.value = `Couldn't open ${h.name}: ${cantKeep(e)}`;
    return false;
  }
  if (!(await adopt(open, k, b, view))) return true;
  const here = stillOpen();
  // Ask for permission to save now, while the click that opened the file still counts.
  if (!(await askToEdit(h)) && here()) needsPermission(h.name);
  void askToKeepStorage();
  return true;
}

/**
 * Where files can't be written: keep a copy of a board file here and open
 * that. The file itself isn't changed. Opening a file that's already kept
 * here, unchanged, opens that copy rather than keeping another.
 */
export async function openCopy(f: File) {
  const open = kept;
  let loaded: BoardFile;
  try {
    loaded = loadBoardFile(await f.text(), f.name);
  } catch (e) {
    notice.value = `Couldn't open ${f.name}. ${errorText(e)}`;
    return;
  }
  const { board: b, view } = loaded;
  const text = serialize(b, view);
  let k: Kept;
  try {
    const same = await findKeptByText(text);
    if (same) k = same.inFile ? same : await writeKept({ ...same, inFile: true }, same.modified);
    else k = await createKept({ title: b.title, text, inFile: true });
  } catch (e) {
    notice.value = `Couldn't open ${f.name}: ${cantKeep(e)}`;
    return;
  }
  await adopt(open, k, b, view);
  void askToKeepStorage();
}

/** A new board being made: a second click meanwhile (a double-click's) doesn't make another. */
let making = false;

/** Start a new board, "Untitled" (or "Untitled 2"...), kept here. It gets a file when you first save it. */
export async function newBoard() {
  if (making) return;
  making = true;
  try {
    await makeBoard();
  } finally {
    making = false;
  }
}

async function makeBoard() {
  if (!(await boardLeft()) || !(await readyToLeave())) return;
  const open = kept;
  let k: Kept;
  let b: Board;
  // On the tab last used, the tabs arranged as they were.
  const view: SavedView = { ...DEFAULT_VIEW, ...lastView() };
  try {
    b = emptyBoard(unusedTitle(UNTITLED, (await listKept()).map((i) => i.title)), new Date().toISOString());
    k = await createKept({ title: b.title, text: serialize(b, view), inFile: true });
  } catch (e) {
    notice.value = `Couldn't start a new project: ${cantKeep(e)}`;
    return;
  }
  if (!(await adopt(open, k, b, view))) return;
  void askToKeepStorage();
}

export async function openBoard() {
  if (!(await boardLeft()) || !(await readyToLeave()) || !clickStillCounts()) return;
  if (savesToDisk) {
    const picked = await pick(() => window.showOpenFilePicker({ types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
    if (picked?.[0]) await openHandle(picked[0]);
  } else {
    const f = await chooseFile();
    if (f) await openCopy(f);
  }
}

/**
 * Open one of the boards kept here. For a board with a file, this click is
 * also what the browser needs to ask for permission to edit the file. A
 * second click (a double-click's), once it's open, does nothing.
 */
export async function openFromList(b: Pick<KeptInfo, "id" | "name">) {
  if (!(await boardLeft())) return;
  let k: Kept | undefined;
  try {
    k = await readKept(b.id);
  } catch (e) {
    notice.value = `Couldn't open ${b.name}: ${cantKeep(e)}`;
    return;
  }
  if (kept) return;
  if (!k) {
    notice.value = `${b.name} is no longer kept in this browser.`;
    await refreshList();
    return;
  }
  let parsed: BoardFile;
  try {
    parsed = parseBoardFile(k.text);
  } catch (e) {
    notice.value = `Couldn't open ${k.title}. ${errorText(e)}`;
    return;
  }
  await openKept(k, parsed);
}

/** Remove a board kept here, once you've said so. Its file, if it has one, stays. */
export async function removeFromList(b: KeptInfo) {
  if (!(await boardLeft())) return;
  const sure = await ask({
    title: b.hasFile ? `Remove “${b.name}” from this list?` : `Remove “${b.title}” from this browser?`,
    detail: b.hasFile
      ? `The file itself stays where it is${b.inFile ? "." : ", but changes not saved to it will be lost."}`
      : `This can't be undone. ${savesToDisk ? "Save it to a file first" : "Download a copy first"} if you want to keep it.`,
    action: "Remove",
  });
  if (!sure) return;
  try {
    await removeKept(b.id);
  } catch (e) {
    notice.value = `Couldn't remove ${b.name}. ${errorText(e)}`;
  }
  await refreshList();
}

/** A close in progress (see closeBoard): true once the board is left, false if you chose to stay with it. */
let closing: Promise<boolean> | null = null;

/**
 * The start screen can show while the board is still being stored (see
 * closeBoard). Its actions wait for that, so nothing opens before leaving
 * has asked whatever it needs to; false if you chose to stay with the board.
 */
const boardLeft = async () => closing ?? true;

/** Back to the start screen, storing what's waiting on the way. A second click while it's closing does nothing. */
export async function closeBoard() {
  if (!kept || closing) return;
  const run = leave(kept);
  closing = run;
  try {
    await run;
  } finally {
    if (closing === run) closing = null;
  }
}

async function leave(open: BrowserCopy): Promise<boolean> {
  // Nothing wrong: the start screen shows straight away, and what's waiting
  // is stored behind it. Writing the file can take a moment, and waiting for
  // it made the click look ignored. With a problem showing, stay with the
  // board until it's left: leaving may need to ask about it.
  const atOnce = !problem.value;
  if (atOnce) {
    notice.value = null;
    await refreshList();
    // The list is as kept so far; a title typed just now isn't kept yet.
    const title = board.value.title;
    batch(() => {
      keptBoards.value = keptBoards.value.map((b) => (b.id === open.id ? { ...b, title, name: b.hasFile ? b.name : title } : b));
      screen.value = "start";
    });
  }
  if (!(await readyToLeave())) {
    screen.value = "board";
    return false;
  }
  clearTimeout(timer);
  kept = null;
  file = noFile();
  batch(() => {
    fileName.value = null;
    problem.value = null;
    if (!atOnce) notice.value = null; // the board's, still showing till now
    screen.value = "start";
  });
  await refreshList(); // with what was just stored
  return true;
}

/** Read the list of boards kept here again: the last one opened goes first, then the most recently changed. */
async function refreshList() {
  let all: KeptInfo[];
  try {
    all = await listKept();
  } catch (e) {
    notice.value = `This browser isn't letting ${APP_NAME} keep projects. ${errorText(e)}`;
    all = [];
  }
  const last = all.find((b) => b.id === lastOpened.value);
  batch(() => {
    lastOpened.value = last?.id ?? null;
    keptBoards.value = last ? [last, ...all.filter((b) => b !== last)] : all;
  });
}

/** On page load: the start screen, with the last board opened at the top of the list. */
export async function startUp() {
  lastOpened.value = (await kvGet<{ kept?: string }>("last"))?.kept ?? null;
  await refreshList();
}
