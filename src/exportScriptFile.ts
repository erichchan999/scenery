// The Script tab's menu → Export…: which kind of file (ExportDialog), then
// the script (and its title page, if it's shown) as a Final Draft, Fountain
// or Word file, saved where you choose (Chrome, Edge) or downloaded
// (elsewhere). See exportScript.ts and docx.ts for what's in each.

import { board, currentDraft, showTitlePage } from "./store";
import { errorName, errorText, notice, savesToDisk } from "./files";
import { download } from "./browserBoards";
import { fileNameFromTitle } from "./fileFormat";
import { isEmptyScript, type Script } from "./script";
import { toFdx, toFountain, type Front } from "./exportScript";
import { toDocx } from "./docx";
import { exportOpen } from "./dialogs";
import { recall, remember } from "./prefs";

export type ExportFormat = "fdx" | "fountain" | "docx";

interface Format {
  /** As the Export dialog names it. */
  name: string;
  /** What it's for, under its name. */
  use: string;
  extension: string;
  /** As the Save dialog names it. */
  description: string;
  type: string;
  make: (lines: Script, front?: Front) => string | Uint8Array;
}

export const FORMATS: Record<ExportFormat, Format> = {
  fdx: {
    name: "Final Draft",
    use: "Opens in Final Draft and most screenwriting apps",
    extension: ".fdx",
    description: "Final Draft script",
    type: "application/xml",
    make: toFdx,
  },
  fountain: {
    name: "Fountain",
    use: "Plain text that screenwriting apps and any text editor open",
    extension: ".fountain",
    description: "Fountain script",
    type: "text/plain",
    make: toFountain,
  },
  docx: {
    name: "Word",
    use: "A Word document laid out as the script prints",
    extension: ".docx",
    description: "Word document",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    make: toDocx,
  },
};

export const EXPORT_FORMATS = Object.keys(FORMATS) as ExportFormat[];

const LAST_FORMAT = "scenery.exportFormat";

/** The kind of file last exported to in this browser: the one the Export dialog starts on. */
export function lastExportFormat(): ExportFormat {
  const f = recall(LAST_FORMAT);
  return EXPORT_FORMATS.includes(f as ExportFormat) ? (f as ExportFormat) : "fdx";
}

const nothingToExport = () => isEmptyScript(currentDraft(board.value).script);

/** Script → Export…: ask which kind of file; or say why there's nothing to export. */
export function openExport() {
  if (nothingToExport()) {
    notice.value = "There's nothing to export yet: the script is empty.";
    return;
  }
  exportOpen.value = true;
}

/** Export the draft being worked on, asking where to (or downloading it); or say why there's nothing to export. */
export async function exportScript(format: ExportFormat) {
  const b = board.value;
  const draft = currentDraft(b);
  const lines = draft.script;
  if (nothingToExport()) {
    notice.value = "There's nothing to export yet: the script is empty.";
    return;
  }
  remember(LAST_FORMAT, format);
  const f = FORMATS[format];
  // The title page goes with it as the Script tab shows it: if it's shown, even with only the title on it.
  const data = f.make(lines, showTitlePage.value ? { title: b.title, page: draft.titlePage, always: true } : undefined);
  const name = fileNameFromTitle(b.title, f.extension);
  if (!savesToDisk) return download(name, data);

  let h: FileSystemFileHandle;
  try {
    h = await window.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: f.description, accept: { [f.type]: [f.extension] } }],
      startIn: "documents",
      id: "scenery-export",
    });
  } catch (e) {
    if (errorName(e) !== "AbortError") notice.value = `The browser couldn't show the file dialog. ${errorText(e)}`;
    return;
  }
  try {
    const w = await h.createWritable();
    await w.write(typeof data === "string" ? data : new Blob([data as BlobPart]));
    await w.close();
  } catch (e) {
    notice.value = `Couldn't export to ${h.name}. ${errorText(e)}`;
  }
}
