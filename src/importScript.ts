// File → Script → Import: a screenplay from another program into the Script
// tab, in place of what's there (Ctrl+Z on the Script tab puts that back).
// Or drop the file onto the script's page.

import { batch } from "@preact/signals";
import { board, change, scriptCaretRequest, scriptSel, showTab } from "./store";
import { errorName, errorText, notice, savesToDisk } from "./files";
import { UNTITLED, hasTitlePage } from "./model";
import { caretAt, isEmptyScript } from "./script";
import { ImportError, SCRIPT_EXTENSIONS, decodeText, parseScriptFile, type Imported } from "./scriptImport";

/** Ask for a screenplay file: the browser's own Open dialog. Null if cancelled. */
async function pickFile(): Promise<File | null> {
  if (savesToDisk) {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [
          {
            description: "Screenplays (Final Draft, Fountain, text)",
            accept: { "text/plain": [".fountain", ".spmd", ".txt"], "application/xml": [".fdx"] },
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
 * The script in place of the one there, as one change on the Script tab.
 * Its title page comes too, if it has one; and its title, if the project
 * hasn't been named yet.
 */
function putInScript(imported: Imported, name: string) {
  const b = board.value;
  if (!isEmptyScript(b.script) && !confirm(`Replace the script with “${name}”? Ctrl+Z undoes it.`)) return;
  // The file's own name, where it's the same title, for its capitals ("Big Fish" rather than "BIG FISH").
  const fromFile = baseName(name);
  const named = imported.title && fromFile.toLowerCase() !== imported.title.toLowerCase() ? imported.title : fromFile;
  const title = untitled(b.title) && named ? named : b.title;
  const titlePage = hasTitlePage(imported.titlePage) ? imported.titlePage : b.titlePage;
  batch(() => {
    showTab("script");
    change((cur) => ({ ...cur, title, script: imported.lines, titlePage }), "script");
    // The caret to the top of the new script.
    scriptSel.value = caretAt(0, 0);
    scriptCaretRequest.value = { sel: caretAt(0, 0), n: (scriptCaretRequest.value?.n ?? 0) + 1 };
  });
}

/** Read a screenplay file and put it in the Script tab; or say why it can't be. */
export async function importScriptFile(file: File) {
  let imported: Imported;
  try {
    const text = decodeText(new Uint8Array(await file.arrayBuffer()));
    imported = parseScriptFile(file.name, text);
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
