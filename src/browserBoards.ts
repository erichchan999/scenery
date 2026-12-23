// The boards kept in the browser (IndexedDB), one record each: the board's
// text and, if it has one, its file. files.ts keeps the open board's record
// in step with the board.

import { kvDeleteStrict, kvGetStrict, kvList, kvUpdate } from "./idb";
import { overview, type Preview } from "./summary";
import { randomId } from "./drafts";

const PREFIX = "board:";
const key = (id: string) => PREFIX + id;

/** A board kept in this browser. */
export interface Kept {
  id: string;
  title: string;
  /** The board, as a board file's contents. */
  text: string;
  /** When this record was last written. Goes up with every write (even two in one millisecond), so another tab's write shows. */
  modified: number;
  /** The board's file on disk, where the browser can write one. */
  file?: FileSystemFileHandle;
  /** The file's lastModified as of the last time it was read or written here: anything else means it was changed elsewhere. */
  fileModified?: number;
  /**
   * Everything kept here is in a file too: the board's own file, or (with
   * none) the last copy saved or downloaded. A new, untouched board counts.
   */
  inFile: boolean;
}

export type KeptFields = Omit<Kept, "modified">;

/** A board kept here, as listed on the start screen. */
export interface KeptInfo {
  id: string;
  title: string;
  /** Its file's name if it has one, else its title. */
  name: string;
  hasFile: boolean;
  inFile: boolean;
  modified: number;
  /** What's in it: "17 cards · 34 pages". */
  summary: string;
  /** The start of it, to draw small. */
  preview: Preview;
}

const info = (k: Kept): KeptInfo => ({
  id: k.id,
  title: k.title,
  name: k.file?.name ?? k.title,
  hasFile: !!k.file,
  inFile: k.inFile,
  modified: k.modified,
  ...overview(k.text),
});

/**
 * Keep `fields`, if the record is still as this tab last saw it: `expected`
 * is its `modified` then. Otherwise fails with NotFoundError (removed in
 * another tab) or ChangedElsewhereError (changed in another tab). With
 * `expected` null, writes whatever is there.
 */
export function writeKept(fields: KeptFields, expected: number | null): Promise<Kept> {
  return kvUpdate<Kept>(key(fields.id), (old) => {
    if (expected !== null) {
      if (!old) return new DOMException(`${fields.title} is no longer kept in this browser.`, "NotFoundError");
      if (old.modified !== expected) return new DOMException(`${fields.title} was changed in another tab.`, "ChangedElsewhereError");
    }
    return { ...fields, modified: Math.max(Date.now(), (old?.modified ?? 0) + 1) };
  });
}

export const createKept = (fields: Omit<KeptFields, "id">) => writeKept({ id: randomId(""), ...fields }, null);

export const readKept = (id: string) => kvGetStrict<Kept>(key(id));

export const removeKept = (id: string) => kvDeleteStrict(key(id));

/** Every board kept here, most recently changed first. */
export async function listKept(): Promise<KeptInfo[]> {
  return (await kvList<Kept>(PREFIX)).map(info).sort((a, b) => b.modified - a.modified);
}

/** A board kept here, without a file, holding exactly `text`: opening the same file twice doesn't keep it twice. */
export async function findKeptByText(text: string): Promise<Kept | null> {
  return (await kvList<Kept>(PREFIX)).find((k) => !k.file && k.text === text) ?? null;
}

/** The board kept here whose file is `file`, if any. */
export async function findKeptByFile(file: FileSystemFileHandle): Promise<Kept | null> {
  for (const k of await kvList<Kept>(PREFIX)) {
    try {
      if (k.file && (await k.file.isSameEntry(file))) return k;
    } catch {
      // A file that can't be compared any more isn't this one.
    }
  }
  return null;
}

/**
 * `file` is now the board `id`'s file: any other board kept here that had it
 * doesn't any more (its contents were just written over), so it no longer
 * counts as in a file. Best effort: a board that can't be updated is left.
 */
export async function releaseFile(file: FileSystemFileHandle, id: string) {
  for (const k of await kvList<Kept>(PREFIX)) {
    if (k.id === id || !k.file) continue;
    try {
      if (!(await k.file.isSameEntry(file))) continue;
      const { file: _file, fileModified: _fileModified, modified, ...rest } = k;
      await writeKept({ ...rest, inFile: false }, modified);
    } catch {
      // Can't compare or update this one: leave it.
    }
  }
}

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

/** Let the user pick a board file with the browser's own Open dialog (where there's no File System Access). Null if cancelled. */
export function chooseFile(): Promise<File | null> {
  document.querySelectorAll("input.file-chooser").forEach((old) => old.remove());
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.className = "file-chooser";
    input.accept = ".scenery";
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
export function download(name: string, data: string | Uint8Array) {
  // Not "application/json": a browser could add ".json" to the name to match.
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: "application/octet-stream" }));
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
