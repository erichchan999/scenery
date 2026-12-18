import { useEffect, useRef } from "preact/hooks";
import { board, canRedo, canUndo, clearSelection, deleteSelection, duplicateSelection, redo, selectAll, selection, split, startEditing, tab, undo } from "../store";
import { Timeline, fitTimeline } from "./Timeline";
import { Scratch, fitScratch } from "./Scratch";
import { SplitBar } from "./SplitBar";
import { SelectionBar } from "./Toolbar";
import { DragLayer } from "./DragLayer";
import { StartScreen } from "./StartScreen";
import { AutoSaveToggle, BoardTitle, FileBanner, FileMenu, SaveStatus } from "./FileBar";
import { closeBoard, openBoard, saveAs, saveNow, screen } from "../files";
import { APP_NAME } from "../appName";
import { printTab } from "../print";
import { Tabs } from "./Tabs";
import { ScriptTab, selectAllScript, zoomScriptTo } from "./ScriptTab";
import { pointerArea, pointerAt } from "../pointer";
import { draggingIds } from "../drag";
import { AddMenu, addAreaAt, closeAddMenu, openAddMenu } from "./AddMenu";
import { dialogOpen, helpOpen } from "../dialogs";
import { HelpButton, HelpDialog } from "./HelpDialog";
import { isTextField, shortcutKey } from "../dom";

/** Rename the board to what's typed in its title field, if that's open. */
function finishTitle() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.classList.contains("board-title-input")) el.blur();
}

function onKeyDown(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey;
  const key = shortcutKey(e);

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
    printTab();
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
    if (tab.value === "script") return zoomScriptTo(1);
    // The area under the pointer, as for Ctrl+A; with the pointer elsewhere, the scratch area.
    closeAddMenu(); // it would be left over a different spot
    if (pointerArea() === "timeline") fitTimeline();
    else fitScratch();
    return;
  }
  if (mod && key === "d") e.preventDefault();

  if (isTextField(e.target)) return; // text fields (and the script) have their own undo, Delete, Enter
  if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return; // pressing a focused button

  if (tab.value === "script") return scriptKey(e);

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

/** Keys on the Script tab with the keyboard outside the script (on a button, say). */
function scriptKey(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey;
  const key = shortcutKey(e);
  if (mod && key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
    e.preventDefault();
    redo();
  } else if (mod && key === "a") {
    e.preventDefault();
    selectAllScript();
  } else if (e.key === "?") {
    helpOpen.value = true;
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
        <button type="button" class="app-name" title="Close this project and go back to the start screen" onClick={() => void closeBoard()}>
          {APP_NAME}
        </button>
        <FileMenu />
        <span class="topbar-rule" aria-hidden="true" />
        <BoardTitle />
        <Tabs />
        <div class="topbar-middle">{tab.value === "cards" && <SelectionBar />}</div>
        <SaveStatus />
        <AutoSaveToggle />
        <HelpButton />
      </header>
      <FileBanner />
      {tab.value === "script" ? (
        <ScriptTab />
      ) : (
        <>
          <main ref={panes} class="panes" style={{ gridTemplateRows: `minmax(0, ${s}fr) 7px minmax(0, ${1 - s}fr)` }}>
            <Timeline />
            <SplitBar container={panes} />
            <Scratch />
          </main>
          <DragLayer />
          <AddMenu />
        </>
      )}
      {helpOpen.value && <HelpDialog />}
    </div>
  );
}
