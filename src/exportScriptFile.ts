// The drafts menu → Export…: which kind of file (ExportDialog), then the
// draft you're on as one, saved where you choose (Chrome, Edge) or
// downloaded (elsewhere). For other programs, that's its script and title
// page (exportScript.ts, docx.ts); for this one, all of it (exportDraft.ts).

import { board, currentDraft } from "./store";
import { exportFile, notice } from "./files";
import { FILE_EXTENSION, FILE_TYPE, fileNameFromTitle } from "./fileFormat";
import type { Board, Draft } from "./model";
import { isEmptyScript } from "./script";
import { toFdx, toFountain, type Front } from "./exportScript";
import { toDocx } from "./docx";
import { draftFile, draftFileTitle } from "./exportDraft";
import { exportOpen } from "./dialogs";
import { recall, remember } from "./prefs";
import { APP_NAME } from "./appName";

export type ExportFormat = "fdx" | "fountain" | "docx" | "scenery";

interface Format {
  /** As the Export dialog names it. */
  name: string;
  /** What it's for, under its name. */
  use: string;
  extension: string;
  /** As the Save dialog names it. */
  description: string;
  type: string;
  /** What the file's called: the project's title, if it doesn't say. */
  title?: (b: Board, d: Draft) => string;
  make: (b: Board, d: Draft) => string | Uint8Array;
}

/** The title page always goes with the script, even with only the title on it (hidden on the Script tab or not). */
const front = (b: Board, d: Draft): Front => ({ title: b.title, page: d.titlePage, always: true });

export const FORMATS: Record<ExportFormat, Format> = {
  fdx: {
    name: "Final Draft",
    use: "Opens in Final Draft and most screenwriting apps",
    extension: ".fdx",
    description: "Final Draft script",
    type: "application/xml",
    make: (b, d) => toFdx(d.script, front(b, d)),
  },
  fountain: {
    name: "Fountain",
    use: "Plain text that screenwriting apps and any text editor open",
    extension: ".fountain",
    description: "Fountain script",
    type: "text/plain",
    make: (b, d) => toFountain(d.script, front(b, d)),
  },
  docx: {
    name: "Word",
    use: "A Word document laid out as the script prints",
    extension: ".docx",
    description: "Word document",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    make: (b, d) => toDocx(d.script, front(b, d)),
  },
  scenery: {
    name: APP_NAME,
    use: "A new project with only this draft in it, notes and comments too",
    extension: FILE_EXTENSION,
    description: `${APP_NAME} project`,
    type: FILE_TYPE,
    title: draftFileTitle,
    make: draftFile,
  },
};

export const EXPORT_FORMATS = Object.keys(FORMATS) as ExportFormat[];

const LAST_FORMAT = "scenery.exportFormat";

/** The kind of file last exported to in this browser: the one the Export dialog starts on. */
export function lastExportFormat(): ExportFormat {
  const f = recall(LAST_FORMAT);
  return EXPORT_FORMATS.includes(f as ExportFormat) ? (f as ExportFormat) : "fdx";
}

/** The drafts menu → Export…: ask which kind of file; or say why there's nothing to export. */
export function openExport() {
  if (isEmptyScript(currentDraft(board.value).script)) notice.value = "There's nothing to export yet: the script is empty.";
  else exportOpen.value = true;
}

/** Export the draft you're on as this kind of file, asking where to (or downloading it). */
export async function exportAs(format: ExportFormat) {
  remember(LAST_FORMAT, format);
  const b = board.value;
  const d = currentDraft(b);
  const { title, extension, description, type, make } = FORMATS[format];
  await exportFile(fileNameFromTitle(title?.(b, d) ?? b.title, extension), make(b, d), { description, accept: { [type]: [extension] } });
}
