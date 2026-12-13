import { useEffect, useRef } from "preact/hooks";
import { board, canRedo, canUndo, clearSelection, deleteSelection, duplicateSelection, redo, selectAll, selection, split, startEditing, undo } from "../store";
import { Timeline, fitTimeline } from "./Timeline";
import { Scratch, fitScratch } from "./Scratch";
import { SplitBar } from "./SplitBar";
import { SelectionBar } from "./Toolbar";
import { DragLayer } from "./DragLayer";
import { StartScreen } from "./StartScreen";
import { AutoSaveToggle, BoardTitle, FileBanner, FileMenu, SaveStatus } from "./FileBar";
import { closeBoard, openBoard, saveAs, saveNow, screen } from "../files";
import { APP_NAME } from "../appName";
import { printBeatSheet } from "../print";
import { pointerArea, pointerAt } from "../pointer";
import { draggingIds } from "../drag";
import { AddMenu, addAreaAt, closeAddMenu, openAddMenu } from "./AddMenu";
import { dialogOpen, helpOpen } from "../dialogs";
import { HelpButton, HelpDialog } from "./HelpDialog";
import { isTextField } from "../dom";

/** Rename the board to what's typed in its title field, if that's open. */
function finishTitle() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.classList.contains("board-title-input")) el.blur();
}

function onKeyDown(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey;
  // On a non-Latin layout Ctrl+S types "Ctrl+ы" (and on AZERTY Ctrl+0 is
  // "Ctrl+à"): go by where the key is instead. Not with Alt: on Windows AltGr
  // is Ctrl+Alt, and AltGr+S is how Polish types "ś".
  const byPlace = mod && !e.altKey && !/^[a-z0-9]$/i.test(e.key) && /^(Key[A-Z]|Digit\d)$/.test(e.code);
  const key = byPlace ? e.code.slice(-1).toLowerCase() : e.key.toLowerCase();

  // Dialogs have their own keys.
  if (dialogOpen()) {
    if (mod && (key === "p" || key === "s" || key === "o")) e.preventDefault();
    return;
  }

  // Files and printing: these work everywhere, even while typing, instead of the browser's own.
  // A title still being typed counts first (it's only renamed on Enter or leaving the field):
  // otherwise a new board's first Ctrl+S would suggest "Untitled", and Ctrl+O would drop it.
  if (mod && (key === "p" || key === "o" || key === "s")) finishTitle();
  if (mod && key === "p" && screen.value === "board") {
    e.preventDefault();
    printBeatSheet();
    return;
  }
  if (mod && key === "o") {
    e.preventDefault();
    void openBoard();
    return;
  }
  if (mod && key === "s") {
    e.preventDefault();
    if (screen.value !== "board") return;
    void (e.shiftKey ? saveAs() : saveNow());
    return;
  }
  if (screen.value !== "board") return;

  // Take these from the browser even while typing (reset zoom, bookmark).
  if (mod && key === "0") {
    e.preventDefault();
    // The area under the pointer, as for Ctrl+A; with the pointer elsewhere, the scratch area.
    closeAddMenu(); // it would be left over a different spot
    if (pointerArea() === "timeline") fitTimeline();
    else fitScratch();
    return;
  }
  if (mod && key === "d") e.preventDefault();

  if (isTextField(e.target)) return; // text fields have their own undo, Delete, Enter
  if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return; // pressing a focused button

  if (mod && key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
    e.preventDefault();
    redo();
  } else if (mod && key === "d") {
    duplicateSelection();
  } else if (mod && key === "a") {
    // Everything in the area under the pointer; with the pointer elsewhere, everything.
    e.preventDefault();
    selectAll(pointerArea() ?? "all");
  } else if ((e.key === "Delete" || e.key === "Backspace") && selection.value.size) {
    e.preventDefault();
    deleteSelection();
  } else if (e.key === "Tab" && !mod && !e.shiftKey && !e.altKey) {
    // Over the board, Tab opens the menu of things to add there (as in
    // Houdini's network editor). Elsewhere, or going from control to control
    // with the keyboard, it moves the focus, as usual.
    const at = pointerAt();
    const area = at && addAreaAt(at);
    const keyboardFocus = document.activeElement instanceof HTMLElement && document.activeElement.matches(":focus-visible");
    if (at && area && !keyboardFocus && draggingIds.value.size === 0) {
      e.preventDefault();
      openAddMenu(at, area);
    }
  } else if (e.key === "?") {
    helpOpen.value = true;
  } else if (e.key === "Escape") {
    clearSelection();
  } else if (e.key === "Enter" && selection.value.size === 1) {
    e.preventDefault();
    const [id] = selection.value;
    startEditing({ id });
  }
}

export function App() {
  const panes = useRef<HTMLElement>(null);

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const tabTitle = screen.value === "board" ? `${board.value.title} · ${APP_NAME}` : APP_NAME;
  useEffect(() => {
    document.title = tabTitle;
  }, [tabTitle]);

  if (screen.value === "start") return <StartScreen />;

  const s = split.value;
  return (
    <div class="app" data-can-undo={String(canUndo.value)} data-can-redo={String(canRedo.value)}>
      <header class="topbar">
        <button type="button" class="app-name" title="Close this board and go back to the start screen" onClick={() => void closeBoard()}>
          {APP_NAME}
        </button>
        <FileMenu />
        <span class="topbar-rule" aria-hidden="true" />
        <BoardTitle />
        <div class="topbar-middle">
          <SelectionBar />
        </div>
        <SaveStatus />
        <AutoSaveToggle />
        <HelpButton />
      </header>
      <FileBanner />
      <main ref={panes} class="panes" style={{ gridTemplateRows: `minmax(0, ${s}fr) 7px minmax(0, ${1 - s}fr)` }}>
        <Timeline />
        <SplitBar container={panes} />
        <Scratch />
      </main>
      <DragLayer />
      <AddMenu />
      {helpOpen.value && <HelpDialog />}
    </div>
  );
}
