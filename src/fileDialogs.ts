// Asking for a file, to open or to save to: with the browser's own dialogs
// where it can write into files on disk (Chromium's File System Access API);
// elsewhere (Firefox, Safari), files come in through a file box and go out
// as downloads.

import { notice } from "./dialogs";
import { errorName, errorText } from "./words";

/** This browser can write into files on disk (Chrome, Edge...). */
export const savesToDisk = typeof window !== "undefined" && "showSaveFilePicker" in window && "showOpenFilePicker" in window;

/** This browser can't (Firefox, Safari...): files only come in by Open project… and go out as downloads. */
export const downloadsOnly = typeof window !== "undefined" && !savesToDisk;

let picking = false;

/** A file dialog is up, or on its way. */
export const pickingFile = () => picking;

/**
 * Run a file picker; null if the user cancelled it, or there's one up
 * already: a second click or key press (a double-click's) doesn't ask for
 * another, which the browser would refuse.
 */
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

/** Ask for a file of this type to open; null if cancelled. `id`: whose dialog it is, as each opens in the folder it was last in. */
export async function pickToOpen(type: FilePickerAcceptType, id: string): Promise<FileSystemFileHandle | null> {
  const picked = await pick(() => window.showOpenFilePicker({ types: [type], startIn: "documents", id }));
  return picked?.[0] ?? null;
}

/** Ask where to save a file of this type; null if cancelled. (Choosing one that's there already empties it.) */
export const pickToSave = (suggestedName: string, type: FilePickerAcceptType, id: string): Promise<FileSystemFileHandle | null> =>
  pick(() => window.showSaveFilePicker({ suggestedName, types: [type], startIn: "documents", id }));

/** Ask for a file to read where there are no pickers, one with any of these extensions; null if cancelled. */
export function chooseFile(extensions: readonly string[]): Promise<File | null> {
  // (One left by a browser that doesn't say when it's cancelled.)
  document.querySelectorAll("input.file-chooser").forEach((old) => old.remove());
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.className = "file-chooser";
    input.accept = extensions.join(",");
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

/** Save `data` as a file, the browser's usual way: into Downloads, or wherever it asks. */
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
