// The drafts menu → Import new draft…, or a file dropped onto the script's page: a
// screenplay from another program comes in as a new draft (Ctrl+Z on it
// takes it out again), and a project file's drafts as importDraftFile.ts
// brings them in. Nothing already here is replaced. See importScript.ts and
// importDocx.ts for how each kind of screenplay file is read.

import { batch } from "@preact/signals";
import { board, changeDraft, currentDraft, importAsDraft, scriptCaretRequest, scriptSel, showTab } from "./store";
import { errorName, errorText, notice, savesToDisk, stillOpen } from "./files";
import { UNTITLED, hasTitlePage, type Draft } from "./model";
import { FILE_EXTENSION } from "./fileFormat";
import { caretAt, isEmptyScript } from "./script";
import { ImportError, SCRIPT_EXTENSIONS, decodeText, parseScriptFile, type Imported } from "./importScript";
import { isZip, parseDocx } from "./importDocx";
import { importProject } from "./importDraftFile";

/** Ask for a screenplay or project file: the browser's own Open dialog. Null if cancelled. */
async function pickFile(): Promise<File | null> {
  if (savesToDisk) {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [
          {
            description: "Scripts (Final Draft, Fountain, Word, text) and projects",
            accept: {
              "text/plain": [".fountain", ".spmd", ".txt"],
              "application/xml": [".fdx"],
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
              "application/x-scenery+json": [FILE_EXTENSION],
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
    input.accept = [...SCRIPT_EXTENSIONS, FILE_EXTENSION].join(",");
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

/** Nothing in it at all: no script, no notes, no comments (a new project's first draft). Somewhere to put a script without making a draft. */
const blank = (d: Draft) => isEmptyScript(d.script) && d.notes.length === 0 && d.comments.length === 0 && !d.locked;

/**
 * The script as a new draft, named after the file, and worked on; or, if
 * the draft being worked on has nothing in it at all, in that one. Its
 * title page comes too, if it has one; and its title, if the project hasn't
 * been named yet. Either way, one change that Ctrl+Z on it takes back.
 */
function putInScript(imported: Imported, name: string) {
  const b = board.value;
  // The file's own name, where it's the same title, for its capitals ("Big Fish" rather than "BIG FISH").
  const fromFile = baseName(name);
  const named = imported.title && fromFile.toLowerCase() !== imported.title.toLowerCase() ? imported.title : fromFile;
  const title = untitled(b.title) && named ? named : b.title;
  const titlePage = hasTitlePage(imported.titlePage) ? imported.titlePage : null;
  batch(() => {
    showTab("script");
    if (blank(currentDraft(b))) {
      changeDraft(
        (d) => ({ ...d, script: imported.lines, titlePage: titlePage ?? d.titlePage }),
        (cur) => (cur.title === title ? cur : { ...cur, title }),
      );
      // The caret to the top of the new script.
      scriptSel.value = caretAt(0, 0);
      scriptCaretRequest.value = { sel: caretAt(0, 0), n: (scriptCaretRequest.value?.n ?? 0) + 1 };
      return;
    }
    const d = importAsDraft(fromFile, imported.lines, titlePage, title);
    notice.value = `Imported “${name}” as a new draft, “${d.name}”. Ctrl+Z on the Script tab takes it back.`;
  });
}

/**
 * A Word document: by its name, or a zip with no extension to go by. Other
 * zips (Celtx, Highland...) are read as their names say, which says why they
 * can't be imported.
 */
const isWord = (name: string, bytes: Uint8Array) => /\.(?:docx|docm|dotx|dotm)$/i.test(name) || (!/\.[^./\\]+$/.test(name) && isZip(bytes));

/** A project file: by its name, or by what's in it. */
const isProject = (name: string, text: string) => name.toLowerCase().endsWith(FILE_EXTENSION) || /^\s*\{\s*"format"\s*:\s*"scenery"/.test(text);

/** Import a file: a screenplay as a new draft, a project's drafts as it has them; or say why it can't be. Not into another project, if this one's left while it's read. */
export async function importFile(file: File) {
  const here = stillOpen();
  let imported: Imported;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isWord(file.name, bytes)) imported = await parseDocx(bytes);
    else {
      const text = decodeText(bytes);
      if (isProject(file.name, text)) return here() ? importProject(file.name, text) : undefined;
      imported = parseScriptFile(file.name, text);
    }
  } catch (e) {
    notice.value = `Couldn't import ${file.name}. ${e instanceof ImportError ? e.message : errorText(e)}`;
    return;
  }
  if (here()) putInScript(imported, file.name);
}

/** The drafts menu → Import new draft…. */
export async function importAny() {
  const file = await pickFile();
  if (file) await importFile(file);
}
