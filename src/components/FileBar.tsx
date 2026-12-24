// The file parts of the top bar (menu, title, file name, Auto save), the banner
// under it for anything that stops saving, and the notice that comes up at the
// foot of the window for anything else worth saying.

import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { board, renameBoard, tab } from "../store";
import {
  allowSaving,
  autoSave,
  changedSinceSave,
  fileName,
  keepMine,
  keepMineHere,
  keepState,
  loadFileVersion,
  loadOtherTabVersion,
  newBoard,
  openBoard,
  problem,
  retrySave,
  saveAs,
  saveNow,
  saveState,
  setAutoSave,
} from "../files";
import { downloadsOnly } from "../fileDialogs";
import { notice, titleEditing } from "../dialogs";
import { composing, keep } from "../dom";
import { backToScript } from "../scriptHandle";
import { CloseIcon, DownloadIcon, InfoIcon, NewIcon, OpenIcon, RevertIcon, SaveAsIcon, SaveIcon, WarningIcon } from "./icons";
import { Menu, MenuAction, MenuHeading } from "./Menu";

/** Save As, where the browser writes into files; elsewhere, the way to get a file out. */
const SAVE_AS_LABEL = downloadsOnly ? "Download a copy" : "Save As…";

export function FileMenu() {
  return (
    <Menu
      class="file-menu"
      label="File"
      button={(opener) => (
        <button type="button" class="bar-btn file-menu-button" {...opener}>
          File
        </button>
      )}
    >
      <MenuHeading>Project</MenuHeading>
      <MenuAction icon={<NewIcon />} label="New project" run={newBoard} />
      <MenuAction icon={<OpenIcon />} label="Open project…" keys="Ctrl+O" run={openBoard} />
      {downloadsOnly ? (
        <MenuAction icon={<DownloadIcon />} label="Download a copy" keys="Ctrl+S" run={saveNow} />
      ) : (
        <>
          <MenuAction icon={<SaveIcon />} label="Save" keys="Ctrl+S" run={saveNow} />
          <MenuAction icon={<SaveAsIcon />} label="Save As…" keys="Ctrl+Shift+S" run={saveAs} />
          <MenuAction icon={<RevertIcon />} label="Revert to saved" run={loadFileVersion} disabled={!fileName.value || !changedSinceSave.value} />
        </>
      )}
    </Menu>
  );
}

/** How many letters wide the title's box is, where a browser can't fit it to what's typed itself. */
const titleSize = (title: string) => Math.max(title.length, 8);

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
      size={titleSize(title)}
      onInput={(e) => (e.currentTarget.size = titleSize(e.currentTarget.value))}
      onKeyDown={(e) => {
        if (composing(e) || (e.key !== "Enter" && e.key !== "Escape")) return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === "Enter");
        if (tab.value === "script") backToScript(); // to go on writing
      }}
      onBlur={() => titleEditing.value && finish(true)}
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
      aria-label="Auto save"
      aria-checked={on}
      aria-disabled={available ? undefined : "true"}
      title={tip}
      onMouseDown={keep}
      onClick={() => available && setAutoSave(!on)}
    >
      <span class="autosave-label">Auto save</span>
      <span class="switch" aria-hidden="true">
        <span class="knob" />
      </span>
    </button>
  );
}

/** What's stopping saving, and the ways out of it; and any passing notice. Its buttons go with it: they don't take the keyboard with them. */
export function FileBanner() {
  const p = problem.value;
  const btn = (label: string, run: () => unknown) => (
    <button type="button" class="btn small" onMouseDown={keep} onClick={() => void run()}>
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
          <WarningIcon size={18} />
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
          <InfoIcon size={18} />
          <span class="banner-text">{notice.value}</span>
          <button type="button" class="icon-btn small" aria-label="Dismiss" title="Dismiss" onMouseDown={keep} onClick={() => (notice.value = null)}>
            <CloseIcon />
          </button>
        </div>
      )}
    </>
  );
}
