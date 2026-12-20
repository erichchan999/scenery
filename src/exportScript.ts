// File → Script → Export: the script (and its title page) as a Final Draft
// or Fountain file, saved where you choose (Chrome, Edge) or downloaded
// (elsewhere).

import { board, currentDraft } from "./store";
import { errorName, errorText, notice, savesToDisk } from "./files";
import { download } from "./browserBoards";
import { fileNameFromTitle } from "./fileFormat";
import { isEmptyScript, type Script } from "./script";
import { toFdx, toFountain, type Front } from "./scriptExport";

export type ExportFormat = "fdx" | "fountain";

const FORMATS: Record<ExportFormat, { extension: string; description: string; type: string; make: (lines: Script, front: Front) => string }> = {
  fdx: { extension: ".fdx", description: "Final Draft script", type: "application/xml", make: toFdx },
  fountain: { extension: ".fountain", description: "Fountain script", type: "text/plain", make: toFountain },
};

/** Export the draft being worked on, asking where to (or downloading it); or say why there's nothing to export. */
export async function exportScript(format: ExportFormat) {
  const b = board.value;
  const draft = currentDraft(b);
  const lines = draft.script;
  if (isEmptyScript(lines)) {
    notice.value = "There's nothing to export yet: the script is empty.";
    return;
  }
  const f = FORMATS[format];
  const text = f.make(lines, { title: b.title, page: draft.titlePage });
  const name = fileNameFromTitle(b.title, f.extension);
  if (!savesToDisk) return download(name, text);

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
    await w.write(text);
    await w.close();
  } catch (e) {
    notice.value = `Couldn't export to ${h.name}. ${errorText(e)}`;
  }
}
