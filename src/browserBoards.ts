// Boards kept in the browser, for browsers that can't save into a file on
// disk (Firefox, Safari, and Chromium browsers with that turned off).
//
// Each board is stored in IndexedDB and, to the rest of the app, works like a
// file: it's read, written and timestamped the same way, so autosave, the
// Auto save switch and "changed elsewhere" (here: in another tab) all work
// unchanged. Files come in with Open board… (a copy is kept here) and go out
// with Download a copy.

import { FILE_EXTENSION } from "./fileFormat";
import { kvDeleteStrict, kvGetStrict, kvList, kvUpdate } from "./idb";

const PREFIX = "board:";

interface Stored {
  id: string;
  title: string;
  text: string;
  /** When it was last written; goes up with every write, even two in the same millisecond. */
  modified: number;
}

/** A board kept in this browser, as listed on the start screen. */
export interface BrowserBoardInfo {
  id: string;
  title: string;
  modified: number;
}

const titleOf = (text: string, fallback: string) => {
  try {
    const t = (JSON.parse(text) as { title?: unknown }).title;
    return typeof t === "string" && t.trim() ? t.trim() : fallback;
  } catch {
    return fallback;
  }
};

async function store(id: string, text: string): Promise<Stored> {
  return kvUpdate<Stored>(PREFIX + id, (old) => ({
    id,
    title: titleOf(text, old?.title ?? "Untitled"),
    text,
    modified: Math.max(Date.now(), (old?.modified ?? 0) + 1),
  }));
}

/** A board kept in this browser, with the parts of a file handle the app uses. */
export class BrowserBoard {
  readonly kind = "browser";
  constructor(
    readonly id: string,
    private title: string,
  ) {}

  /** The board's title, as of the last read or write. */
  get name() {
    return this.title;
  }

  async getFile(): Promise<File> {
    const s = await kvGetStrict<Stored>(PREFIX + this.id);
    if (!s) throw new DOMException(`${this.title} is no longer kept in this browser.`, "NotFoundError");
    this.title = s.title;
    return new File([s.text], this.title + FILE_EXTENSION, { type: "application/json", lastModified: s.modified });
  }

  async createWritable() {
    let text = "";
    return {
      write: async (data: string) => void (text += data),
      close: async () => {
        this.title = (await store(this.id, text)).title;
      },
      abort: async () => {},
    };
  }

  // Nothing to ask: the board is the site's own.
  async queryPermission(): Promise<PermissionState> {
    return "granted";
  }
  async requestPermission(): Promise<PermissionState> {
    return "granted";
  }
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Every board kept here, most recently changed first. */
export async function listBrowserBoards(): Promise<BrowserBoardInfo[]> {
  const all = await kvList<Stored>(PREFIX);
  return all.map(({ id, title, modified }) => ({ id, title, modified })).sort((a, b) => b.modified - a.modified);
}

/** Keep a new board here, holding `text` (a board file's contents). */
export async function createBrowserBoard(text: string): Promise<BrowserBoard> {
  const id = newId();
  const s = await store(id, text);
  return new BrowserBoard(id, s.title);
}

/** The board kept here that holds exactly `text`, if there is one: opening the same file twice doesn't keep it twice. */
export async function findBrowserBoard(text: string): Promise<BrowserBoard | null> {
  const same = (await kvList<Stored>(PREFIX)).find((s) => s.text === text);
  return same ? new BrowserBoard(same.id, same.title) : null;
}

export const removeBrowserBoard = (id: string) => kvDeleteStrict(PREFIX + id);

/** "Untitled", or "Untitled 2" and so on if that's taken. */
export function unusedTitle(base: string, taken: readonly string[]) {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/**
 * Ask the browser not to clear the boards kept here when the disk runs low.
 * Firefox asks you once; others decide for themselves. Either way it's only
 * a request, and clearing the site's data by hand still removes them.
 */
export async function askToKeepStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not available here: nothing to do.
  }
}

/** Let the user pick a board file with the browser's own Open dialog. Null if cancelled. */
export function chooseFile(): Promise<File | null> {
  document.querySelectorAll("input.file-chooser").forEach((old) => old.remove());
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.className = "file-chooser";
    // Just ".json": some systems can't filter on a double extension like ".scenes.json".
    input.accept = ".json,application/json";
    input.hidden = true;
    const finish = (file: File | null) => {
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => finish(null), { once: true });
    document.body.append(input);
    input.click();
  });
}

/** Save `text` as a file, the browser's usual way: into Downloads, or wherever it asks. */
export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  // Long enough for any browser to have started the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
