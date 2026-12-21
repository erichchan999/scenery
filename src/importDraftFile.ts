// The drafts menu → Import new draft… with a project file (another copy of this one,
// sent out to be read and sent back, say): its drafts come in as new drafts.
// A file with one draft comes straight in; one with more asks which
// (ImportDraftDialog). See importDraft.ts for what comes in, and
// importScriptFile.ts for picking the file.

import { board, importDrafts, showTab } from "./store";
import { BoardFileError, parseBoardFile, titleFromFileName } from "./fileFormat";
import { errorText, notice } from "./files";
import { planImport, type DraftImport } from "./importDraft";
import { importOffer } from "./dialogs";
import type { Board } from "./model";

/** Import a project file's drafts: the one it has straight in; or ask which of them (ImportDraftDialog). */
export function importProject(name: string, text: string) {
  let theirs: Board;
  try {
    theirs = parseBoardFile(text).board;
  } catch (e) {
    notice.value = e instanceof BoardFileError ? `Couldn't import from “${name}”. ${e.message}` : `Couldn't read “${name}”: ${errorText(e)}`;
    return;
  }
  const plan = planImport(board.value, theirs, titleFromFileName(name));
  if (plan.length === 1) finishImport(theirs, name, plan);
  else importOffer.value = { name, board: theirs, plan };
}

/** Import the drafts asked for (ImportDraftDialog's Import). */
export function acceptImport(ids: readonly string[]) {
  const offer = importOffer.value;
  importOffer.value = null;
  if (offer) finishImport(offer.board, offer.name, offer.plan.filter((p) => ids.includes(p.id)));
}

/** Import `chosen` of a file's drafts, work on the first, and say what came in. */
function finishImport(theirs: Board, name: string, chosen: readonly DraftImport[]) {
  const first = importDrafts(theirs, chosen.map((p) => p.id), titleFromFileName(name));
  if (!first) return;
  showTab("script");
  const what = chosen.length === 1 ? `“${name}” as a new draft, “${first.name}”` : `${chosen.length} drafts from “${name}”`;
  notice.value = `Imported ${what}. Ctrl+Z on the Script tab takes it back.`;
}

/** "3 comments", "1 note". */
const countText = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a draft brings with it: "2 notes, 3 comments"; "" for none. */
export function itsNotes(p: DraftImport): string {
  return [p.notes && countText(p.notes, "note", "notes"), p.comments && countText(p.comments, "comment", "comments")].filter(Boolean).join(", ");
}
