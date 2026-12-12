// The file parts of the top bar (menu, title, save status) and the banner
// under it for anything that stops saving.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, renameBoard } from "../store";
import {
  allowSaving,
  fileName,
  keepMine,
  loadFileVersion,
  newBoard,
  notice,
  openBoard,
  problem,
  retrySave,
  saveAs,
  saveState,
} from "../files";
import { printBeatSheet } from "../print";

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
          {item("New board…", "", newBoard)}
          {item("Open board…", "Ctrl+O", openBoard)}
          {item("Save As…", "Ctrl+Shift+S", saveAs)}
          <hr />
          {item("Export…", "Ctrl+P", printBeatSheet)}
        </div>
      )}
    </div>
  );
}

/** The board's title; click to rename. */
export function BoardTitle() {
  const [editing, setEditing] = useState(false);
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

/** "Saved", "Saving…" or "Not saved", after the file's name. */
export function SaveStatus() {
  const name = fileName.value;
  if (!name) return null;
  const state = saveState.value;
  const text = state === "saved" ? "Saved" : state === "stopped" ? "Not saved" : "Saving…";
  return (
    <span class={`file-status ${state}`} title={name} aria-live="polite">
      <span class="file-name">{name}</span> · <span class="save-state">{text}</span>
    </span>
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
        {p.kind === "conflict" && (
          <>
            {btn("Load the file's version", loadFileVersion)}
            {btn("Keep mine, overwrite the file", keepMine)}
          </>
        )}
        {p.kind === "unreadable" && btn("Overwrite it with mine", keepMine)}
        {p.kind === "permission" && btn("Allow saving", allowSaving)}
        {p.kind === "error" && btn("Try again", retrySave)}
        {p.kind !== "conflict" && p.kind !== "permission" && btn("Save As…", saveAs)}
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
