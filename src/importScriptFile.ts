// The Script tab's menu → Import…: a screenplay from another program into
// the Script tab, in place of the draft being worked on (Ctrl+Z on the
// Script tab puts that back). Or drop the file onto the script's page. See
// importScript.ts and importDocx.ts for how each kind of file is read.

import { batch } from "@preact/signals";
import { LOCKED, board, changeDraft, currentDraft, scriptCaretRequest, scriptSel, showTab } from "./store";
import { errorName, errorText, notice, savesToDisk } from "./files";
import { UNTITLED, hasTitlePage } from "./model";
import { caretAt, isEmptyScript } from "./script";
import { reanchor } from "./anchors";
import { ImportError, SCRIPT_EXTENSIONS, decodeText, parseScriptFile, type Imported } from "./importScript";
import { isZip, parseDocx } from "./importDocx";

/** Ask for a screenplay file: the browser's own Open dialog. Null if cancelled. */
async function pickFile(): Promise<File | null> {
  if (savesToDisk) {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [
          {
            description: "Screenplays (Final Draft, Fountain, Word, text)",
            accept: {
              "text/plain": [".fountain", ".spmd", ".txt"],
              "application/xml": [".fdx"],
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
            },
          },
        ],
        excludeAcceptAllOption: false,
        startIn: "documents",
        id: "scenery-import",
      });
      return h ? await h.getFile() : null;
    } catch (e) {
      if (errorName(e) !== "AbortError") notice.value = `The browser couldn't show the file dialog. ${errorText(e)}`;
      return null;
    }
  }
  document.querySelectorAll("input.script-chooser").forEach((old) => old.remove());
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.className = "script-chooser";
    input.accept = SCRIPT_EXTENSIONS.join(",");
    input.hidden = true;
    const done = (f: File | null) => {
      input.remove();
      resolve(f);
    };
    input.addEventListener("change", () => done(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => done(null), { once: true });
    document.body.append(input);
    input.click();
  });
}

/** Still the name a new project gets: "Untitled", "Untitled 2"... */
const untitled = (title: string) => new RegExp(`^${UNTITLED}(?: \\d+)?$`).test(title);

/** "Big Fish.fdx" → "Big Fish". */
const baseName = (name: string) => name.replace(/\.[^.]+$/, "").trim();

/**
 * The script in place of the draft being worked on, as one change to it.
 * Its title page comes too, if it has one; and its title, if the project
 * hasn't been named yet. The draft's notes and comments stay on the same
 * text, where the new script has it.
 */
function putInScript(imported: Imported, name: string) {
  const b = board.value;
  const draft = currentDraft(b);
  if (draft.locked) {
    notice.value = LOCKED;
    return;
  }
  const others = b.drafts.length > 1;
  if (!isEmptyScript(draft.script) && !confirm(`Replace ${others ? `“${draft.name}”` : "the script"} with “${name}”? Ctrl+Z undoes it.`)) return;
  // The file's own name, where it's the same title, for its capitals ("Big Fish" rather than "BIG FISH").
  const fromFile = baseName(name);
  const named = imported.title && fromFile.toLowerCase() !== imported.title.toLowerCase() ? imported.title : fromFile;
  const title = untitled(b.title) && named ? named : b.title;
  batch(() => {
    showTab("script");
    changeDraft(
      (d) => ({
        ...d,
        script: imported.lines,
        titlePage: hasTitlePage(imported.titlePage) ? imported.titlePage : d.titlePage,
        notes: reanchor(d.notes, d.script, imported.lines),
        comments: reanchor(d.comments, d.script, imported.lines),
      }),
      (cur) => (cur.title === title ? cur : { ...cur, title }),
    );
    // The caret to the top of the new script.
    scriptSel.value = caretAt(0, 0);
    scriptCaretRequest.value = { sel: caretAt(0, 0), n: (scriptCaretRequest.value?.n ?? 0) + 1 };
  });
}

/**
 * A Word document: by its name, or a zip with no extension to go by. Other
 * zips (Celtx, Highland...) are read as their names say, which says why they
 * can't be imported.
 */
const isWord = (name: string, bytes: Uint8Array) => /\.(?:docx|docm|dotx|dotm)$/i.test(name) || (!/\.[^./\\]+$/.test(name) && isZip(bytes));

/** Read a screenplay file and put it in the Script tab; or say why it can't be. */
export async function importScriptFile(file: File) {
  let imported: Imported;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    imported = isWord(file.name, bytes) ? await parseDocx(bytes) : parseScriptFile(file.name, decodeText(bytes));
  } catch (e) {
    notice.value = `Couldn't import ${file.name}. ${e instanceof ImportError ? e.message : errorText(e)}`;
    return;
  }
  putInScript(imported, file.name);
}

/** File → Script → Import a script. */
export async function importScript() {
  const file = await pickFile();
  if (file) await importScriptFile(file);
}
