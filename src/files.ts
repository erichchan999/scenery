// The open board: new, open, reopen, saving, Save As, and what to do when
// saving can't go ahead (changed elsewhere, permission, errors).
//
// Every board is kept in the browser (browserBoards.ts), stored there a
// moment after each change, so closing the tab never loses work. Where the
// browser can write into files on disk (Chrome, Edge and other Chromium
// browsers, with the File System Access API, which works for a page opened
// from disk too), a board can also have a file: chosen the first time you
// save it (Ctrl+S), or the one you opened. Auto save on keeps that file up to
// date live; off, changes wait for Ctrl+S. Elsewhere (Firefox, Safari) a page
// can't write into a file: Open board… keeps a copy of one, and Ctrl+S
// downloads a copy.

import { batch, effect, signal, untracked } from "@preact/signals";
import type { Board } from "./model";
import { board, boardToSave, camera, loadBoard, replaceBoard, split } from "./store";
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
import { titleEditing } from "./dialogs";
import { APP_NAME } from "./appName";

/** Autosave waits this long after the last change. */
export const SAVE_DELAY = 800;

// The app's old name, kept so the file dialogs still open in the folder they remember.
const PICKER_ID = "scene-cards";
const FILE_TYPES: FilePickerAcceptType[] = [{ description: `${APP_NAME} board`, accept: { "application/x-scenery+json": [FILE_EXTENSION] } }];

/** This browser can write into files on disk (Chrome, Edge...). */
export const savesToDisk = typeof window !== "undefined" && "showSaveFilePicker" in window && "showOpenFilePicker" in window;

/** This browser can't (Firefox, Safari...): files only come in by Open board… and go out as downloads. */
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

/** What Reopen opens: the last board opened, or a file an earlier version of the app remembered. */
export interface Recent {
  name: string;
  id?: string;
  file?: FileSystemFileHandle;
}
export const recent = signal<Recent | null>(null);

/** The other boards kept in this browser, for the start screen. */
export const otherBoards = signal<KeptInfo[]>([]);

// ---------- The open board ----------

/** Its record in the browser; null on the start screen. */
let keptId: string | null = null;
/** The record's `modified` as of this tab's last read or write (null: write whatever is there). */
let keptModified: number | null = 0;
/** What the browser holds, as far as we know. */
let keptBoard: Board | null = null;
let keptView: SavedView = DEFAULT_VIEW;
/** What the browser holds about the file, so a change to that (a save to the file, say) is kept too. */
let keptFileState = "";

/** The board's file, if it has one. */
let file: FileSystemFileHandle | null = null;
/** The file's lastModified as of our last read or write: anything else means someone else wrote it. */
let fileModified = 0;
/** What the file holds (without one: the last copy saved or downloaded), as far as we know. */
let fileBoard: Board | null = null;
let fileView: SavedView = DEFAULT_VIEW;

let fileProblem: Problem | null = null;
let keptProblem: Problem | null = null;

let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> | null = null;
let writingFile = false;
/** The board as it was when you last agreed to leave it with changes not kept: trying again doesn't ask twice. */
let agreedToLose: Board | null = null;
/** Goes up whenever another board is opened (or none): a slow write for the one before then changes nothing. */
let opened = 0;

const currentView = (): SavedView => ({ split: split.value, pan: camera.value.pan, zoom: camera.value.zoom });
const sameView = (a: SavedView, b: SavedView) => a.split === b.split && a.zoom === b.zoom && a.pan.x === b.pan.x && a.pan.y === b.pan.y;
const fileStateFor = (b: Board) => JSON.stringify([file?.name ?? null, fileModified, b === fileBoard]);

const needsKeep = () =>
  keptId !== null && (board.value !== keptBoard || !sameView(currentView(), keptView) || fileStateFor(board.value) !== keptFileState);
const needsFile = () => file !== null && (board.value !== fileBoard || !sameView(currentView(), fileView));
const behindFile = () => board.value !== fileBoard;
/**
 * Another tab changed the board (or left it unreadable): hold everything,
 * the file included, until you choose. Other trouble keeping it in the
 * browser (storage full, say) still lets the file be saved.
 */
const holdAll = () => keptProblem?.kind === "conflict" || keptProblem?.kind === "unreadable";

/**
 * True if closing now would lose changes to the board's content: ones not
 * yet kept in the browser (nor written to the board's file).
 */
export function hasUnsavedChanges() {
  if (screen.value !== "board" || keptId === null || board.value === keptBoard) return false;
  return !(file !== null && board.value === fileBoard);
}

function applyView(v: SavedView) {
  split.value = v.split;
  camera.value = { pan: v.pan, zoom: v.zoom };
}

/** Bring the signals the UI shows up to date. */
function showState() {
  problem.value = keptProblem ?? fileProblem;
  keepState.value = keptProblem ? "stopped" : needsKeep() ? "pending" : "kept";
  changedSinceSave.value = keptId !== null && behindFile();
  // Not saving to the file, nor (with a problem in the browser) keeping it there: the dot shows red.
  const fileKeepsUp = file !== null && autoSave.value && !fileProblem && !holdAll();
  if (fileProblem || (keptProblem && !fileKeepsUp)) saveState.value = "stopped";
  else if (writingFile) saveState.value = "saving";
  // With Auto save on, where you've scrolled is saved too; off, only changes to the board count as waiting.
  else if (file && autoSave.value) saveState.value = needsFile() ? "pending" : "saved";
  else saveState.value = keptId !== null && behindFile() ? "pending" : "saved";
}

function stop(place: ProblemPlace, kind: ProblemKind, message: string) {
  const p = { place, kind, message };
  if (place === "browser") {
    keptProblem = p;
    // A clash with another tab holds everything; other trouble keeping it
    // here leaves a pending save to the file to go ahead.
    if (holdAll()) clearTimeout(timer);
  } else {
    fileProblem = p;
  }
  showState();
}

const errorName = (e: unknown) => (e instanceof DOMException || e instanceof Error ? e.name : "");
const errorText = (e: unknown) => (e instanceof Error || e instanceof DOMException ? e.message : String(e));

/** Saving to the file stopped because something failed: say why, in words. */
function fileFailed(e: unknown) {
  const name = file?.name ?? "the file";
  const kind = errorName(e);
  if (kind === "NotAllowedError" || kind === "SecurityError") {
    stop("file", "permission", `The browser isn't letting ${APP_NAME} save to ${name}.`);
  } else if (kind === "NotFoundError") {
    stop("file", "missing", `${name} has been moved, renamed or deleted, so changes can't be saved to it.`);
  } else {
    stop("file", "error", `Couldn't save to ${name}. ${errorText(e)}`);
  }
}

/** Keeping the board in the browser failed: say why. */
function keptFailed(e: unknown) {
  const title = board.value.title;
  const kind = errorName(e);
  if (kind === "ChangedElsewhereError") stop("browser", "conflict", `${title} was changed in another tab since it was last saved here.`);
  else if (kind === "NotFoundError") stop("browser", "missing", `${title} has been removed from this browser (in another tab), so changes can't be kept.`);
  else if (kind === "QuotaExceededError") stop("browser", "error", `Couldn't keep ${title}: this browser's storage for ${APP_NAME} is full.`);
  else stop("browser", "error", `Couldn't keep ${title} in this browser. ${errorText(e)}`);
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

// ---------- Saving ----------

function schedule() {
  if (keptId === null) return;
  clearTimeout(timer);
  showState();
  if (holdAll()) return;
  const toFile = autoSave.value && !fileProblem && needsFile();
  if (toFile || (!keptProblem && needsKeep())) timer = setTimeout(() => void save(), SAVE_DELAY);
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
  if (keptId === null || holdAll()) return;
  const at = opened;
  // `b` is what's compared with later; `content` what gets written (see boardToSave).
  const b = board.value;
  const content = boardToSave();
  const view = currentView();
  writing = (async () => {
    if (toFile && file && !fileProblem && needsFile() && !(await changedInAnotherTab(at))) await writeFile(b, content, view, at);
    if (at === opened && !keptProblem) await keep(b, content, view, at);
  })();
  try {
    await writing;
  } finally {
    writing = null;
  }
  if (at === opened) schedule(); // anything changed while writing
}

/**
 * Before writing the file: has another tab changed the board since this one
 * last kept it? Then stop, with the choice, rather than write this tab's
 * version over the file first. (Keeping it would find out too, but after.)
 */
async function changedInAnotherTab(at: number): Promise<boolean> {
  if (keptModified === null || keptProblem) return false;
  let k: Kept | undefined;
  try {
    k = await readKept(keptId!);
  } catch {
    return false; // storage trouble: keeping it says so
  }
  if (at !== opened || !k || k.modified === keptModified) return false;
  stop("browser", "conflict", `${board.value.title} was changed in another tab since it was last saved here.`);
  return true;
}

async function writeFile(b: Board, content: Board, view: SavedView, at: number) {
  const f = file!;
  // With Auto save off, a change of view alone never counted as unsaved, so
  // writing it shouldn't show as saving either.
  if (autoSave.value || b !== fileBoard) {
    writingFile = true;
    saveState.value = "saving";
  }
  try {
    const onDisk = await f.getFile();
    if (onDisk.lastModified !== fileModified) {
      if (at === opened && f === file) stop("file", "conflict", `${f.name} was changed outside ${APP_NAME} since it was last saved here.`);
      return;
    }
    await writeTo(f, content, view);
    const after = await f.getFile();
    if (at !== opened || f !== file) return;
    fileModified = after.lastModified;
    fileBoard = b;
    fileView = view;
  } catch (e) {
    if (at === opened && f === file) fileFailed(e);
  } finally {
    writingFile = false;
  }
}

/** Store the board in the browser, with what's known about its file, unless another tab changed it meanwhile. */
async function keep(b: Board, content: Board, view: SavedView, at: number) {
  const state = fileStateFor(b);
  if (b === keptBoard && sameView(view, keptView) && state === keptFileState) return;
  const fields: KeptFields = { id: keptId!, title: content.title, text: serialize(content, view), fileModified, inFile: b === fileBoard };
  if (file) fields.file = file;
  try {
    const k = await writeKept(fields, keptModified);
    if (at !== opened) return;
    keptModified = k.modified;
    keptBoard = b;
    keptView = view;
    keptFileState = state;
  } catch (e) {
    if (at === opened) keptFailed(e);
  }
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
  const at = opened;
  if (keptId === null || writing) return;
  if (!keptProblem) {
    // A save that starts and finishes during the read makes what was read out of date.
    const known = keptModified;
    let k: Kept | undefined;
    try {
      k = await readKept(keptId);
    } catch {
      return; // storage trouble: the next save says so
    }
    if (at !== opened || writing || keptProblem || keptModified !== known) return;
    if (!k) return stop("browser", "missing", `${board.value.title} has been removed from this browser (in another tab), so changes can't be kept.`);
    if (k.modified !== keptModified) {
      if (board.value !== keptBoard) {
        stop("browser", "conflict", `${board.value.title} was changed in another tab, and you have changes here that aren't kept yet.`);
      } else {
        takeKeptVersion(k);
      }
      return;
    }
  }
  const f = file;
  if (!f || fileProblem || holdAll()) return;
  const known = fileModified;
  let onDisk: File;
  try {
    onDisk = await f.getFile();
  } catch (e) {
    if (at === opened && f === file) fileFailed(e);
    return;
  }
  if (at !== opened || f !== file || writing || fileModified !== known || onDisk.lastModified === fileModified) return;
  if (behindFile()) {
    stop("file", "conflict", `${f.name} was changed outside ${APP_NAME}, and you have changes here that aren't saved to it yet.`);
    return;
  }
  await takeFileVersion(f, onDisk, at);
}

/** Replace the board with the version another tab kept (undoable), along with what it knew about the file. */
function takeKeptVersion(k: Kept) {
  let parsed;
  try {
    parsed = parseBoardFile(k.text, { keptInBrowser: true });
  } catch (e) {
    stop("browser", "unreadable", `${board.value.title} was changed in another tab and can't be read any more. ${errorText(e)}`);
    return;
  }
  clearTimeout(timer);
  // Keep looking where you were looking; the view gets kept with the next change.
  keptModified = k.modified;
  keptView = currentView();
  if (JSON.stringify(parsed.board) !== JSON.stringify(board.value)) replaceBoard(parsed.board);
  keptBoard = board.value;
  file = k.file ?? null;
  fileModified = k.fileModified ?? 0;
  fileBoard = k.inFile ? board.value : null;
  fileView = keptView;
  keptFileState = fileStateFor(board.value);
  // That tab knew where the file stands; any real trouble with it shows again on the next save.
  fileProblem = null;
  keptProblem = null;
  fileName.value = file?.name ?? null;
  schedule();
}

/** Replace the board with what's in the file now (undoable). */
async function takeFileVersion(f: FileSystemFileHandle, onDisk: File, at: number) {
  let parsed;
  try {
    parsed = parseBoardFile(await onDisk.text());
  } catch (e) {
    if (at === opened && f === file) stop("file", "unreadable", `${f.name} was changed outside ${APP_NAME} and can't be read any more. ${errorText(e)}`);
    return;
  }
  if (at !== opened || f !== file) return;
  clearTimeout(timer);
  fileModified = onDisk.lastModified;
  // Keep looking where you were looking; the view gets saved with the next change.
  fileView = currentView();
  if (JSON.stringify(parsed.board) !== JSON.stringify(board.value)) replaceBoard(parsed.board);
  fileBoard = board.value; // only the view changed out there: nothing to undo
  fileProblem = null;
  schedule(); // keeps the file's version in the browser too
}

// ---------- Ways out of a problem ----------

/** Load the file's version instead of yours (a conflict, or Revert to saved). Ctrl+Z gets yours back. */
export async function loadFileVersion() {
  const f = file;
  const at = opened;
  if (!f) return;
  try {
    await takeFileVersion(f, await f.getFile(), at);
  } catch (e) {
    if (at === opened && f === file) fileFailed(e);
  }
}

/** Revert to saved: drop the changes the file doesn't have. Undoable. */
export const revertToSaved = loadFileVersion;

/** A conflict with the file: overwrite it with what's here. */
export async function keepMine() {
  const f = file;
  if (!f) return;
  try {
    fileModified = (await f.getFile()).lastModified;
  } catch (e) {
    return fileFailed(e);
  }
  fileBoard = null; // write even if nothing changed here
  fileProblem = null;
  await save(true);
}

/** A conflict in the browser: load the version another tab kept instead of yours. Ctrl+Z gets yours back. */
export async function loadOtherTabVersion() {
  const id = keptId;
  const at = opened;
  if (id === null) return;
  try {
    const k = await readKept(id);
    if (at !== opened) return;
    if (!k) return stop("browser", "missing", `${board.value.title} has been removed from this browser (in another tab), so changes can't be kept.`);
    takeKeptVersion(k);
  } catch (e) {
    if (at === opened) keptFailed(e);
  }
}

/** A conflict in the browser, or the board removed in another tab: keep yours. */
export async function keepMineHere() {
  if (keptId === null) return;
  keptModified = null; // write whatever is there
  keptBoard = null;
  keptProblem = null;
  await save();
}

/** Permission: ask the browser again (must come from a click). */
export async function allowSaving() {
  const f = file;
  if (!f) return;
  if (!(await askToEdit(f)) || f !== file) return;
  fileProblem = null;
  if (autoSave.value) await save();
  else schedule(); // with Auto save off, changes still wait for Ctrl+S
}

/** Any other error: try again. */
export async function retrySave() {
  const place = problem.value?.place;
  if (place === "browser") keptProblem = null;
  else fileProblem = null;
  await save(place === "file" || autoSave.value);
}

// ---------- Saving to a file ----------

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
  if (keptId === null) return;
  if (!savesToDisk) return downloadCopy();
  if (!file) return saveAs();
  // Pressing Ctrl+S is also a way out of a lost permission (the key press lets
  // the browser ask) or a failed save; other problems wait for the banner.
  if (fileProblem?.kind === "permission") await allowSaving();
  else if (fileProblem?.kind === "error") fileProblem = null;
  await save(true);
}

/**
 * Save to a new file and carry on in that one; the old file stays as it was
 * last saved. Where the browser can't write into files, download a copy.
 */
export async function saveAs() {
  if (keptId === null) return;
  if (!savesToDisk) return downloadCopy();
  const suggestedName = file?.name.toLowerCase().endsWith(FILE_EXTENSION) ? file.name : fileNameFromTitle(board.value.title);
  const h = await pick(() => window.showSaveFilePicker({ suggestedName, types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
  if (h) await saveAsHandle(h);
}

export async function saveAsHandle(h: FileSystemFileHandle) {
  const at = opened;
  const id = keptId;
  if (id === null) return;
  const b = board.value;
  const view = currentView();
  try {
    await writeTo(h, boardToSave(), view);
    const modified = (await h.getFile()).lastModified;
    clearTimeout(timer);
    if (writing) await writing;
    if (at !== opened) return;
    file = h;
    fileModified = modified;
    fileBoard = b;
    fileView = view;
    fileProblem = null;
    batch(() => {
      fileName.value = h.name;
      notice.value = null;
    });
    await remember(id, h.name);
  } catch (e) {
    notice.value = `Couldn't save to ${h.name}. ${errorText(e)}`;
    return;
  }
  // Written over another board's file? That board doesn't have it any more.
  await releaseFile(h, id).catch(() => {});
  await save(); // the browser's copy learns about the file now, not in a moment
}

/** Save the board as it is now as a file, the browser's usual way (into Downloads). It carries on being kept here. */
export function downloadCopy() {
  if (keptId === null) return;
  const b = board.value;
  const view = currentView();
  download(fileNameFromTitle(b.title), serialize(boardToSave(), view));
  if (!file) {
    fileBoard = b;
    fileView = view;
    schedule();
  }
}

// ---------- Opening and creating ----------

/**
 * Before leaving this board: store what's waiting (in the browser, and in
 * its file too with Auto save on). Only if the browser couldn't keep it,
 * check it's OK to lose it.
 */
async function readyToLeave(): Promise<boolean> {
  if (screen.value !== "board") return true;
  await save();
  if (!hasUnsavedChanges() || board.value === agreedToLose) return true;
  const msg = `Your latest changes to ${board.value.title} couldn't be kept in this browser and will be lost. Continue anyway?`;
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
  if (typeof navigator === "undefined" || navigator.userActivation?.isActive !== false) return true;
  notice.value = "The browser only shows the file dialog straight after a click, so it didn't this time. Try again: you won't be asked about your changes again.";
  return false;
}

async function adopt(k: Kept, b: Board, view: SavedView) {
  clearTimeout(timer);
  if (writing) await writing;
  opened++;
  keptId = k.id;
  keptModified = k.modified;
  keptBoard = b;
  keptView = view;
  file = k.file ?? null;
  fileModified = k.fileModified ?? 0;
  fileBoard = k.inFile ? b : null;
  fileView = view;
  keptFileState = fileStateFor(b);
  keptProblem = null;
  fileProblem = null;
  agreedToLose = null;
  batch(() => {
    loadBoard(b);
    applyView(view);
    fileName.value = file?.name ?? null;
    notice.value = null;
    screen.value = "board";
    titleEditing.value = false;
    showState();
  });
  await remember(k.id, file?.name ?? b.title);
}

async function remember(id: string, name: string) {
  recent.value = { id, name };
  await kvSet("last", { kept: id });
}

const readable = (k: Kept) => {
  try {
    parseBoardFile(k.text, { keptInBrowser: true });
    return true;
  } catch {
    return false;
  }
};

/**
 * Open a board kept here. One with a file asks for permission to edit the
 * file (this needs the click that opened it), then catches up with it.
 */
async function openKept(k: Kept): Promise<boolean> {
  let parsed;
  try {
    parsed = parseBoardFile(k.text, { keptInBrowser: true });
  } catch (e) {
    notice.value = `Couldn't open ${k.title}. ${errorText(e)}`;
    return false;
  }
  const f = k.file;
  const granted = f ? await askToEdit(f) : true;
  await adopt(k, parsed.board, parsed.view);
  if (!f) return true;
  if (!granted) stop("file", "permission", `${APP_NAME} needs your permission to save changes to ${f.name}.`);
  else await checkOutside();
  return true;
}

/**
 * Open a board file already chosen (where files can be written): the board
 * kept here for it, or else a new one. False (with a notice) if it couldn't be.
 */
export async function openHandle(h: FileSystemFileHandle): Promise<boolean> {
  let known: Kept | null = null;
  try {
    known = await findKeptByFile(h);
  } catch {
    // Can't look: open it afresh.
  }
  if (known && readable(known)) return openKept(known);

  let b: Board;
  let view: SavedView;
  let onDisk: File;
  try {
    onDisk = await h.getFile();
    const text = await onDisk.text();
    // An empty file (a new file a save never reached, say) is an empty board.
    ({ board: b, view } = text.trim() === "" ? { board: emptyBoard(titleFromFileName(h.name)), view: DEFAULT_VIEW } : parseBoardFile(text));
  } catch (e) {
    if (errorName(e) === "NotFoundError") notice.value = `Couldn't find ${h.name}. It may have been moved, renamed or deleted.`;
    else notice.value = e instanceof BoardFileError ? `Couldn't open ${h.name}. ${e.message}` : `Couldn't open ${h.name}. ${errorText(e)}`;
    return false;
  }
  let k: Kept;
  try {
    const fields = { title: b.title, text: serialize(b, view), file: h, fileModified: onDisk.lastModified, inFile: true };
    // A board kept here for this file that can't be read any more is replaced by the file.
    k = known ? await writeKept({ id: known.id, ...fields }, null) : await createKept(fields);
  } catch (e) {
    notice.value = `Couldn't open ${h.name}: this browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    return false;
  }
  await adopt(k, b, view);
  const at = opened;
  // Ask for permission to save now, while the click that opened the file still counts.
  if (!(await askToEdit(h)) && at === opened) stop("file", "permission", `${APP_NAME} needs your permission to save changes to ${h.name}.`);
  void askToKeepStorage();
  return true;
}

/**
 * Where files can't be written: keep a copy of a board file here and open
 * that. The file itself isn't changed. Opening a file that's already kept
 * here, unchanged, opens that copy rather than keeping another.
 */
export async function openCopy(f: File) {
  let b: Board;
  let view: SavedView;
  try {
    const text = await f.text();
    ({ board: b, view } = text.trim() === "" ? { board: emptyBoard(titleFromFileName(f.name)), view: DEFAULT_VIEW } : parseBoardFile(text));
  } catch (e) {
    notice.value = e instanceof BoardFileError ? `Couldn't open ${f.name}. ${e.message}` : `Couldn't open ${f.name}. ${errorText(e)}`;
    return;
  }
  const text = serialize(b, view);
  let k: Kept;
  try {
    const same = await findKeptByText(text);
    if (same) k = same.inFile ? same : await writeKept({ ...same, inFile: true }, same.modified);
    else k = await createKept({ title: b.title, text, inFile: true });
  } catch (e) {
    notice.value = `Couldn't open ${f.name}: this browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    return;
  }
  await adopt(k, b, view);
  void askToKeepStorage();
}

/** Start a new board, "Untitled" (or "Untitled 2"...), kept here, with its title ready to retype. It gets a file when you first save it. */
export async function newBoard() {
  if (!(await readyToLeave())) return;
  let k: Kept;
  let b: Board;
  try {
    b = emptyBoard(unusedTitle("Untitled", (await listKept()).map((i) => i.title)));
    k = await createKept({ title: b.title, text: serialize(b, DEFAULT_VIEW), inFile: true });
  } catch (e) {
    notice.value = `Couldn't start a new board: this browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    return;
  }
  await adopt(k, b, DEFAULT_VIEW);
  titleEditing.value = true;
  void askToKeepStorage();
}

export async function openBoard() {
  if (!(await readyToLeave()) || !clickStillCounts()) return;
  if (savesToDisk) {
    const picked = await pick(() => window.showOpenFilePicker({ types: FILE_TYPES, startIn: "documents", id: PICKER_ID }));
    if (picked?.[0]) await openHandle(picked[0]);
  } else {
    const f = await chooseFile();
    if (f) await openCopy(f);
  }
}

/** Reopen the last board. Its click is also what the browser needs to ask for permission to edit its file. */
export async function reopen() {
  const r = recent.value;
  if (!r) return;
  if (r.file) {
    // A file remembered by an earlier version of the app, before boards were kept here.
    if (!(await askToEdit(r.file))) {
      notice.value = `The browser didn't give ${APP_NAME} permission to edit ${r.name}. Click Reopen to be asked again.`;
      return;
    }
    if (await openHandle(r.file)) return;
    // Moved or deleted: don't offer it again.
    const gone = await r.file.getFile().then(
      () => false,
      (e: unknown) => errorName(e) === "NotFoundError",
    );
    if (gone) {
      recent.value = null;
      await kvDelete("last");
      await refreshList();
    }
    return;
  }
  await openFromList({ id: r.id!, name: r.name });
}

/** Open one of the boards kept here. */
export async function openFromList(b: Pick<KeptInfo, "id" | "name">) {
  let k: Kept | undefined;
  try {
    k = await readKept(b.id);
  } catch (e) {
    notice.value = `Couldn't open ${b.name}: this browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    return;
  }
  if (k) await openKept(k);
  else {
    notice.value = `${b.name} is no longer kept in this browser.`;
    await refreshList();
  }
}

/** Remove a board kept here, once you've said so. Its file, if it has one, stays. */
export async function removeFromList(b: KeptInfo) {
  const msg = b.hasFile
    ? `Remove “${b.name}” from this list? The file itself stays where it is${b.inFile ? "." : ", but changes not saved to it will be lost."}`
    : `Remove “${b.title}” from this browser? This can't be undone. ${savesToDisk ? "Save it to a file first" : "Download a copy first"} if you want to keep it.`;
  if (!confirm(msg)) return;
  try {
    await removeKept(b.id);
  } catch (e) {
    notice.value = `Couldn't remove ${b.name}. ${errorText(e)}`;
  }
  await refreshList();
}

/** Back to the start screen, once the board is kept. */
export async function closeBoard() {
  if (!(await readyToLeave())) return;
  clearTimeout(timer);
  opened++;
  keptId = null;
  keptBoard = null;
  file = null;
  fileBoard = null;
  keptProblem = null;
  fileProblem = null;
  batch(() => {
    fileName.value = null;
    problem.value = null;
    notice.value = null;
    screen.value = "start";
  });
  await refreshList();
}

/** Read the list of boards kept here again. Reopen offers the last one opened (else the one changed last); the list has the rest. */
async function refreshList() {
  let all: KeptInfo[];
  try {
    all = await listKept();
  } catch (e) {
    notice.value = `This browser isn't letting ${APP_NAME} keep boards. ${errorText(e)}`;
    all = [];
  }
  const r = recent.value;
  const last = all.find((b) => b.id === r?.id) ?? (r?.file ? undefined : all[0]);
  if (last) recent.value = { id: last.id, name: last.name };
  else if (!r?.file) recent.value = null;
  otherBoards.value = all.filter((b) => b !== last);
}

/** On page load: the start screen, offering to reopen the last board. */
export async function startUp() {
  // { kept } now; { browser } or { handle } from earlier versions of the app.
  const r = await kvGet<{ kept?: string; browser?: string; handle?: FileSystemFileHandle; name?: string }>("last");
  const id = r?.kept ?? r?.browser;
  if (id) recent.value = { id, name: "" };
  else if (r?.handle && savesToDisk) recent.value = { file: r.handle, name: r.name ?? r.handle.name };
  await refreshList();
}
