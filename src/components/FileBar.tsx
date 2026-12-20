// The file parts of the top bar (menu, title, file name, Auto save) and the banner
// under it for anything that stops saving.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, renameBoard, tab } from "../store";
import {
  allowSaving,
  autoSave,
  changedSinceSave,
  downloadsOnly,
  fileName,
  keepMine,
  keepMineHere,
  keepState,
  loadFileVersion,
  loadOtherTabVersion,
  newBoard,
  notice,
  openBoard,
  problem,
  retrySave,
  saveAs,
  saveNow,
  saveState,
  setAutoSave,
} from "../files";
import { printBeatSheet, printScript } from "../print";
import { exportScript } from "../exportScript";
import { importScript } from "../importScript";
import { importDraft } from "../importDraftFile";
import { titleEditing, titlePageOpen } from "../dialogs";
import { composing } from "../dom";

/** Save As, where the browser writes into files; elsewhere, the way to get a file out. */
const SAVE_AS_LABEL = downloadsOnly ? "Download a copy" : "Save As…";

export function FileMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Set up and taken down as the menu opens and closes, not a frame later: a dialog opened
  // from it would otherwise lose its first Esc to this one.
  useLayoutEffect(() => {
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

  const item = (label: string, keys: string, run: () => unknown, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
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
          <div class="menu-heading" aria-hidden="true">
            Project
          </div>
          {item("New project", "", newBoard)}
          {item("Open project…", "Ctrl+O", openBoard)}
          {downloadsOnly ? (
            item("Download a copy", "Ctrl+S", saveNow)
          ) : (
            <>
              {item("Save", "Ctrl+S", saveNow)}
              {item("Save As…", "Ctrl+Shift+S", saveAs)}
              {item("Revert to saved", "", loadFileVersion, !fileName.value || !changedSinceSave.value)}
            </>
          )}
          <hr />
          {/* The script's and the cards' own, both always there: Ctrl+P prints whichever tab is being worked in. */}
          <div role="group" aria-labelledby="file-menu-script">
            <div id="file-menu-script" class="menu-heading">
              Script
            </div>
            {item("Import…", "", importScript)}
            {item("Import draft…", "", importDraft)}
            {item("Title page…", "", () => (titlePageOpen.value = true))}
            {item("Print…", tab.value === "script" ? "Ctrl+P" : "", printScript)}
            {item("Export as Final Draft…", "", () => exportScript("fdx"))}
            {item("Export as Fountain…", "", () => exportScript("fountain"))}
          </div>
          <hr />
          <div role="group" aria-labelledby="file-menu-cards">
            <div id="file-menu-cards" class="menu-heading">
              Cards
            </div>
            {item("Print beat sheet…", tab.value === "cards" ? "Ctrl+P" : "", printBeatSheet)}
          </div>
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
  // Pressing anywhere else finishes the title first. The board's panes keep
  // focus where it is when pressed, so otherwise the title would only let go
  // once a card's editor took the focus, and finishing it then would end that edit.
  useEffect(() => {
    if (!editing) return;
    const away = (e: PointerEvent) => {
      if (e.target !== input.current) input.current?.blur();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [editing]);

  const title = board.value.title;
  if (!editing) {
    return (
      <button type="button" class="board-title" title="Rename" onClick={() => setEditing(true)}>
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
      aria-label="Project title"
      defaultValue={title}
      size={Math.max(title.length, 8)}
      onKeyDown={(e) => {
        if (composing(e)) return;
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
 * The board's file name, with a dot after it while the file is missing
 * changes that won't reach it by themselves (no file yet, Auto save off, or
 * saving stopped). The dot always keeps its space, so nothing in the top
 * bar moves as it saves.
 */
export function SaveStatus() {
  const name = fileName.value;
  const state = saveState.value;
  const unsaved = state === "stopped" || (!(autoSave.value && name) && state !== "saved");
  const shown = name ?? (downloadsOnly ? "In this browser" : "No file yet");
  const tip = name ?? (downloadsOnly ? "Kept in this browser. Ctrl+S downloads a copy." : "Kept in this browser. Ctrl+S saves a file.");
  const dotTip = state === "stopped" ? "Not saved" : name ? "Unsaved changes (Ctrl+S)" : "Not in a file yet (Ctrl+S)";
  return (
    <span class="file-status" data-state={state} data-kept={keepState.value}>
      <span class="file-name" title={tip}>
        {shown}
      </span>
      <span
        class={`unsaved-dot${unsaved ? " shown" : ""}`}
        role={unsaved ? "img" : undefined}
        aria-label={unsaved ? "Not saved" : undefined}
        aria-hidden={unsaved ? undefined : "true"}
        title={unsaved ? dotTip : undefined}
      />
    </span>
  );
}

/**
 * On: every change writes itself to the board's file. Off: changes wait for
 * Ctrl+S. Greyed out until the board has a file, and always where the
 * browser can't write into files.
 */
export function AutoSaveToggle() {
  const available = !downloadsOnly && fileName.value !== null;
  const on = !downloadsOnly && autoSave.value;
  const tip = downloadsOnly
    ? "Not available in this browser"
    : !fileName.value
      ? "Save to a file first (Ctrl+S)"
      : on
        ? "Every change saves to the file"
        : "Changes wait for Ctrl+S";
  return (
    <button
      type="button"
      role="switch"
      class="autosave"
      aria-checked={on}
      aria-disabled={available ? undefined : "true"}
      title={tip}
      onClick={(e) => {
        if (available) setAutoSave(!on);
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

/** What's stopping saving, and the ways out of it; and any passing notice. */
export function FileBanner() {
  const p = problem.value;
  const btn = (label: string, run: () => unknown) => (
    <button type="button" onClick={() => void run()}>
      {label}
    </button>
  );
  const inBrowser = p?.place === "browser";
  const name = fileName.value;
  // Saving to the file carries on through trouble keeping the board here, unless that has stopped too.
  const fileKeepsUp = name !== null && autoSave.value && saveState.value !== "stopped";
  const after = !inBrowser
    ? "Your changes are kept in this browser meanwhile."
    : p.kind === "conflict" || p.kind === "unreadable"
      ? "Changes here are on hold until you choose."
      : fileKeepsUp
        ? `Changes are still saved to ${name}.`
        : "Changes are on hold until this is sorted.";
  return (
    <>
      {p && (
        <div class={`banner ${p.kind === "conflict" ? "warn" : "error"}`} role="alert" data-place={p.place}>
          <span class="banner-text">
            {p.message} {after}
          </span>
          {inBrowser ? (
            <>
              {p.kind === "conflict" && btn("Load the other tab's version", loadOtherTabVersion)}
              {(p.kind === "conflict" || p.kind === "unreadable") && btn("Keep mine", keepMineHere)}
              {p.kind === "missing" && btn("Keep it in this browser", keepMineHere)}
              {p.kind === "error" && btn("Try again", retrySave)}
              {(p.kind === "missing" || p.kind === "error") && btn(SAVE_AS_LABEL, saveAs)}
            </>
          ) : (
            <>
              {p.kind === "conflict" && btn("Load the file's version", loadFileVersion)}
              {p.kind === "conflict" && btn("Keep mine, overwrite the file", keepMine)}
              {p.kind === "unreadable" && btn("Overwrite it with mine", keepMine)}
              {p.kind === "permission" && btn("Allow saving", allowSaving)}
              {p.kind === "error" && btn("Try again", retrySave)}
              {(p.kind === "missing" || p.kind === "error") && btn("Save As…", saveAs)}
            </>
          )}
        </div>
      )}
      {notice.value && (
        <div class="banner info" role="status">
          <span class="banner-text">{notice.value}</span>
          <button type="button" aria-label="Dismiss" onClick={() => (notice.value = null)}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
