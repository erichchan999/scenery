import { useEffect, useRef } from "preact/hooks";
import {
  board,
  canRedo,
  canUndo,
  clearSelection,
  deleteSelection,
  duplicateSelection,
  groups,
  opened,
  redo,
  selectAll,
  selection,
  showTab,
  sideSplit,
  split,
  startEditing,
  tab,
  toggleSideBySide,
  undo,
} from "../store";
import { Timeline, fitTimeline } from "./Timeline";
import { Scratch, fitScratch } from "./Scratch";
import { SplitBar } from "./SplitBar";
import { SelectionBar } from "./SelectionBar";
import { DragLayer } from "./DragLayer";
import { StartScreen } from "./StartScreen";
import { AutoSaveToggle, BoardTitle, FileBanner, FileMenu, SaveStatus } from "./FileBar";
import { closeBoard, openBoard, saveAs, saveNow, screen } from "../files";
import { APP_NAME } from "../appName";
import { printTab } from "../print";
import { TabBar, TabDragLayer } from "./Tabs";
import { TABS, type Tab } from "../model";
import { groupOf, isShowing } from "../tabs";
import { ScriptTab, selectAllScript, setElementAtCaret, zoomScriptTo } from "./ScriptTab";
import { SideDivider, hiding } from "./SideDivider";
import { ELEMENTS } from "../script";
import { pointerArea, pointerAt } from "../pointer";
import { draggingIds } from "../drag";
import { AddMenu, addAreaAt, closeAddMenu, openAddMenu } from "./AddMenu";
import { compareOpen, dialogOpen, exportOpen, helpOpen, importOffer, pictureOpen, question, renameDraftOpen, titlePageOpen } from "../dialogs";
import { ExportDialog } from "./ExportDialog";
import { RenameDraftDialog } from "./Drafts";
import { ImportDraftDialog } from "./ImportDraftDialog";
import { CompareDrafts } from "./Compare";
import { PictureViewer } from "./Body";
import { QuestionDialog } from "./QuestionDialog";
import { startComposing } from "./margins";
import { HelpDialog } from "./HelpDialog";
import { CardsToolbar } from "./CardsToolbar";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { TitlePageDialog } from "./TitlePageDialog";
import { openFind } from "./FindBar";
import { commentKey, elementKey, historyKey, isTextField, shortcutKey } from "../dom";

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

  // The cards and the script side by side, or the one being worked in alone.
  if (mod && !e.altKey && (e.code === "Backslash" || e.key === "\\")) {
    e.preventDefault();
    toggleSideBySide();
    return;
  }

  // Finding text in the script, from anywhere on its tab (even in the script, or a field).
  if (mod && !e.altKey && !e.shiftKey && key === "f" && tab.value === "script") {
    e.preventDefault();
    openFind();
    return;
  }

  if (isTextField(e.target)) return; // text fields (and the script) have their own undo, Delete, Enter
  if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return; // pressing a focused button

  // The history of the tab being worked in: the cards', or the draft's.
  const history = historyKey(e);
  if (history) {
    e.preventDefault();
    if (history === "undo") undo();
    else redo();
  } else if (e.key === "?") {
    helpOpen.value = tab.value;
  } else if (tab.value === "script") {
    scriptKey(e);
  } else {
    cardsKey(e);
  }
}

/** Keys on the Cards tab, with the keyboard on the board (or a button). */
function cardsKey(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey;
  const key = shortcutKey(e);
  if (mod && key === "d") {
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
  } else if (e.key === "Escape") {
    clearSelection();
  } else if (e.key === "Enter" && selection.value.size === 1 && draggingIds.value.size === 0) {
    e.preventDefault();
    const [id] = selection.value;
    startEditing({ id });
  }
}

/** Keys on the Script tab with the keyboard outside the script (on a button, say). */
function scriptKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && shortcutKey(e) === "a") {
    e.preventDefault();
    selectAllScript();
  } else if (elementKey(e) !== null) {
    e.preventDefault();
    setElementAtCaret(ELEMENTS[elementKey(e)!]);
  } else if (commentKey(e)) {
    e.preventDefault();
    startComposing(commentKey(e)!);
  }
}

export function App() {
  const panes = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLElement>(null);

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const tabTitle = screen.value === "board" ? `${board.value.title} · ${APP_NAME}` : APP_NAME;
  useEffect(() => {
    document.title = tabTitle;
  }, [tabTitle]);

  if (screen.value === "start") {
    return (
      <>
        <StartScreen />
        {question.value && <QuestionDialog />}
      </>
    );
  }

  const s = split.value;
  const g = groups.value;
  const sideBySide = g.length > 1;
  const showing = (t: Tab) => isShowing(g, tab.value, t);
  const side = sideSplit.value;
  // Side by side, the side last clicked or tabbed into is the one the keys, Ctrl+Z and Ctrl+P go to.
  const sideProps = (t: Tab) => ({
    class: "side",
    "data-side": t,
    "data-group": groupOf(g, t),
    "data-active": String(sideBySide && tab.value === t),
    "data-hiding": hiding.value === groupOf(g, t) ? (t === "cards" ? "Let go to hide the cards" : "Let go to hide the script") : undefined,
    style: { gridColumn: groupOf(g, t) * 2 + 1 },
    onPointerDownCapture: (e: PointerEvent) => {
      showTab(t);
      // The cards keep the focus where it is when pressed: out of the script, or keys would still type there.
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused.closest(".side") && !(e.currentTarget as HTMLElement).contains(focused)) focused.blur();
    },
    onFocusCapture: () => showTab(t),
  });
  return (
    <div class="app" data-can-undo={String(canUndo.value)} data-can-redo={String(canRedo.value)}>
      <header class="topbar">
        <button type="button" class="app-name" aria-label={APP_NAME} title="Close project" onClick={() => void closeBoard()}>
          <Logo size={26} />
          <span>{APP_NAME}</span>
        </button>
        <FileMenu />
        <span class="topbar-rule" aria-hidden="true" />
        <BoardTitle />
        <div class="topbar-middle">{showing("cards") && <SelectionBar />}</div>
        <SaveStatus />
        <AutoSaveToggle />
        <ThemeToggle />
      </header>
      <FileBanner />
      {/* A tab bar over each side. The pages are always in the same order here, whichever side
          each is on, so one that stays on screen as the tabs move keeps its scroll and caret. */}
      <main key={opened.value} ref={view} class={sideBySide ? "view split" : "view"} style={sideBySide ? { gridTemplateColumns: `minmax(0, ${side}fr) 7px minmax(0, ${1 - side}fr)` } : undefined}>
        {g.map((_, i) => (
          <TabBar key={i} index={i} />
        ))}
        {sideBySide ? <SideDivider container={view} /> : null}
        {TABS.map((t) =>
          !showing(t) ? null : t === "cards" ? (
            <section key={t} {...sideProps("cards")} aria-label="Cards">
              <CardsToolbar />
              <div ref={panes} class="panes" style={{ gridTemplateRows: `minmax(0, ${s}fr) 7px minmax(0, ${1 - s}fr)` }}>
                <Timeline />
                <SplitBar container={panes} />
                <Scratch />
              </div>
            </section>
          ) : (
            <section key={t} {...sideProps("script")} aria-label="Script">
              <ScriptTab />
            </section>
          ),
        )}
      </main>
      <TabDragLayer />
      {showing("cards") && (
        <>
          <DragLayer />
          <AddMenu />
        </>
      )}
      {helpOpen.value !== null && <HelpDialog />}
      {titlePageOpen.value && <TitlePageDialog />}
      {exportOpen.value && <ExportDialog />}
      {renameDraftOpen.value && <RenameDraftDialog />}
      {importOffer.value && <ImportDraftDialog />}
      {compareOpen.value && <CompareDrafts />}
      {pictureOpen.value && <PictureViewer />}
      {question.value && <QuestionDialog />}
    </div>
  );
}
