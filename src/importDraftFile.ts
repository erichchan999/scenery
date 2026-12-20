// Import draft…: pick another project file (another copy of this one, sent
// out to be read and sent back, say), see what importing each of its drafts
// would do, and import those wanted. See importDraft.ts for what comes in.

import { board, importDrafts } from "./store";
import { BoardFileError, parseBoardFile, titleFromFileName } from "./fileFormat";
import { errorText, notice, pickProjectFile } from "./files";
import { planImport } from "./importDraft";
import { importOffer } from "./dialogs";
import type { Board, Draft } from "./model";

/** Ask for the file, and say what importing its drafts would do (ImportDraftDialog); or why there's nothing to. */
export async function importDraft() {
  const f = await pickProjectFile();
  if (!f) return;
  let theirs: Board;
  try {
    theirs = parseBoardFile(await f.text()).board;
  } catch (e) {
    notice.value = e instanceof BoardFileError ? `Couldn't import a draft from “${f.name}”. ${e.message}` : `Couldn't read “${f.name}”: ${errorText(e)}`;
    return;
  }
  const plan = planImport(board.value, theirs, titleFromFileName(f.name));
  if (plan.every((p) => p.nothing)) {
    notice.value = `“${f.name}” has nothing this project hasn't already: its ${plan.length === 1 ? "draft is" : "drafts are"} the same as here, with no notes or comments new to them.`;
    return;
  }
  importOffer.value = { name: f.name, board: theirs, plan };
}

/** Import the drafts asked for, as the offer has them: the draft worked on then, the first it changed or brought in. */
export function acceptImport(ids: readonly string[]): Draft | null {
  const offer = importOffer.value;
  importOffer.value = null;
  return offer ? importDrafts(offer.board, ids, titleFromFileName(offer.name)) : null;
}

/** "3 comments", "1 reply". */
export function countText(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
