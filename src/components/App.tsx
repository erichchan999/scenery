import { useEffect, useRef } from "preact/hooks";
import { board, canRedo, canUndo, clearSelection, deleteSelection, duplicateSelection, redo, selectAll, selection, split, startEditing, undo } from "../store";
import { Timeline } from "./Timeline";
import { Scratch, fitScratch } from "./Scratch";
import { SplitBar } from "./SplitBar";
import { SelectionBar } from "./Toolbar";
import { DragLayer } from "./DragLayer";
import { StartScreen } from "./StartScreen";
import { AutoSaveToggle, BoardTitle, FileBanner, FileMenu, SaveStatus } from "./FileBar";
import { closeBoard, openBoard, saveAs, saveNow, screen } from "../files";
import { APP_NAME } from "../appName";
import { printBeatSheet } from "../print";
import { pointerArea } from "../pointer";
import { dialogOpen, helpOpen } from "../dialogs";
import { HelpButton, HelpDialog } from "./HelpDialog";

/** True while the user is typing into a text field: leave their keys alone. */
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable);

/** Rename the board to what's typed in its title field, if that's open. */
function finishTitle() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.classList.contains("board-title-input")) el.blur();
}

function onKeyDown(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();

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
    fitScratch();
    return;
  }
  if (mod && key === "d") e.preventDefault();

  if (isTyping(e.target)) return; // text fields have their own undo, Delete, Enter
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
  } else if (e.key === "?") {
    helpOpen.value = true;
  } else if (e.key === "Escape") {
    clearSelection();
  } else if (e.key === "Enter" && selection.value.size === 1) {
    e.preventDefault();
    const [id] = selection.value;
    startEditing({ id, field: id in board.value.cards ? "heading" : "label" });
  }
}

export function App() {
  const panes = useRef<HTMLElement>(null);

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // The tab shows which board is open.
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
      {helpOpen.value && <HelpDialog />}
    </div>
  );
}
