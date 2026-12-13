// The file parts of the top bar (menu, title, file name, Auto save) and the banner
// under it for anything that stops saving.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, renameBoard } from "../store";
import {
  allowSaving,
  autoSave,
  fileName,
  keepMine,
  keptInBrowser,
  loadFileVersion,
  newBoard,
  notice,
  openBoard,
  problem,
  retrySave,
  saveAs,
  saveState,
  setAutoSave,
} from "../files";
import { printBeatSheet } from "../print";
import { titleEditing } from "../dialogs";

/** Save As, where boards are files; where they're kept in the browser, the way to get a file out. */
export const SAVE_AS_LABEL = keptInBrowser ? "Download a copy" : "Save As…";

export function FileMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  const item = (label: string, keys: string, run: () => unknown) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        setOpen(false);
        void run();
      }}
    >
      <span>{label}</span>
      <kbd>{keys}</kbd>
    </button>
  );

  return (
    <div class="file-menu" ref={root}>
      <button type="button" class="file-menu-button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        File
      </button>
      {open && (
        <div class="menu" role="menu">
          {item(keptInBrowser ? "New board" : "New board…", "", newBoard)}
          {item("Open board…", "Ctrl+O", openBoard)}
          {item(SAVE_AS_LABEL, "Ctrl+Shift+S", saveAs)}
          <hr />
          {item("Export…", "Ctrl+P", printBeatSheet)}
        </div>
      )}
    </div>
  );
}

/** The board's title; click to rename. */
export function BoardTitle() {
  const editing = titleEditing.value;
  const setEditing = (on: boolean) => (titleEditing.value = on);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [editing]);

  const title = board.value.title;
  if (!editing) {
    return (
      <button type="button" class="board-title" title="Rename this board" onClick={() => setEditing(true)}>
        {title}
      </button>
    );
  }
  const finish = (save: boolean) => {
    if (save && input.current) renameBoard(input.current.value);
    setEditing(false);
  };
  return (
    <input
      ref={input}
      class="board-title-input"
      aria-label="Board title"
      defaultValue={title}
      size={Math.max(title.length, 8)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        else if (e.key === "Escape") {
          e.stopPropagation();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
    />
  );
}

/**
 * The file's name, with a dot after it while there are changes that won't
 * save by themselves: with Auto save off, or when saving has stopped. No
 * "Saving…" text, and the dot always keeps its space, so nothing in the top
 * bar moves as it saves.
 */
export function SaveStatus() {
  const name = fileName.value;
  if (!name) return null;
  const state = saveState.value;
  const unsaved = state === "stopped" || (!autoSave.value && state !== "saved");
  // Where boards are kept in the browser, there's no file to name: say where it is instead.
  const shown = keptInBrowser ? "In this browser" : name;
  const tip = keptInBrowser
    ? `Kept in this browser, which can't save into files on your disk. File → ${SAVE_AS_LABEL} saves it as a file.`
    : name;
  return (
    <span class="file-status" data-state={state}>
      <span class="file-name" title={tip}>
        {shown}
      </span>
      <span
        class={`unsaved-dot${unsaved ? " shown" : ""}`}
        role={unsaved ? "img" : undefined}
        aria-label={unsaved ? "Not saved" : undefined}
        aria-hidden={unsaved ? undefined : "true"}
        title={unsaved ? (state === "stopped" ? "Not saved" : "Not saved (Ctrl+S to save)") : undefined}
      />
    </span>
  );
}

/** On: every change writes itself to the file. Off: changes wait for Ctrl+S. */
export function AutoSaveToggle() {
  if (!fileName.value) return null;
  const on = autoSave.value;
  return (
    <button
      type="button"
      role="switch"
      class="autosave"
      aria-checked={on}
      title={on ? "Changes save by themselves" : "Changes wait for Ctrl+S"}
      onClick={(e) => {
        setAutoSave(!on);
        // After a mouse click, let go of focus: otherwise Enter, the board's
        // key for editing the selected card, would flip the switch again.
        if (e.detail > 0) e.currentTarget.blur();
      }}
    >
      Auto save
      <span class="switch" aria-hidden="true">
        <span class="knob" />
      </span>
    </button>
  );
}

/** What's stopping saving, and the ways out of it. */
export function FileBanner() {
  const p = problem.value;
  if (p) {
    const btn = (label: string, run: () => unknown) => (
      <button type="button" onClick={() => void run()}>
        {label}
      </button>
    );
    return (
      <div class={`banner ${p.kind === "conflict" ? "warn" : "error"}`} role="alert">
        <span class="banner-text">
          {p.message} {p.kind === "conflict" ? "Changes here are on hold until you choose." : "Changes are on hold until this is sorted."}
        </span>
        {p.kind === "conflict" &&
          (keptInBrowser ? (
            <>
              {btn("Load the other tab's version", loadFileVersion)}
              {btn("Keep mine", keepMine)}
            </>
          ) : (
            <>
              {btn("Load the file's version", loadFileVersion)}
              {btn("Keep mine, overwrite the file", keepMine)}
            </>
          ))}
        {p.kind === "unreadable" && btn("Overwrite it with mine", keepMine)}
        {p.kind === "permission" && btn("Allow saving", allowSaving)}
        {p.kind === "error" && btn("Try again", retrySave)}
        {p.kind !== "conflict" && p.kind !== "permission" && btn(SAVE_AS_LABEL, saveAs)}
      </div>
    );
  }
  if (notice.value) {
    return (
      <div class="banner info" role="status">
        <span class="banner-text">{notice.value}</span>
        <button type="button" aria-label="Dismiss" onClick={() => (notice.value = null)}>
          ×
        </button>
      </div>
    );
  }
  return null;
}
