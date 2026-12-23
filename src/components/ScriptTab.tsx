import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { LOCKED, board, currentDraft, draftId, editScript, groups, isLocked, redo, scriptCaretRequest, scriptSel, scriptZoom, setTitlePageShown, showTitlePage, tab, undo } from "../store";
import { ELEMENT, ELEMENTS, PAGE, isEmptyScript, lineAt, type ElementType } from "../script";
import { ScriptEditor, completion, picker, type PopupAt } from "../scriptEditor";
import { lastSel, scriptEditor, setScriptEditor } from "../scriptHandle";
import { commentKey, keep } from "../dom";
import { CommentsMenu, SelectionActions } from "./Comments";
import { NoteLines, NotesMenu } from "./Notes";
import { SideMargin } from "./Margin";
import { notice } from "../files";
import { clearMarks, marginsShowing, pickAt, refreshMargins, startComposing } from "./margins";
import { snippetAt } from "./Body";
import { DraftSwitcher } from "./Drafts";
import { pageAt, paginate, type Page } from "../paginate";
import { MAX_SCRIPT_ZOOM, clampScriptZoom, wheelPixels } from "../geometry";
import { ZoomControls } from "./ZoomControls";
import { ElementIcon } from "./ElementIcon";
import { FindBar } from "./FindBar";
import { LockedIcon, RenameIcon } from "./icons";
import { MenuCheck, TabMenu } from "./Menu";
import { HelpButton } from "./HelpDialog";
import { titlePageOpen } from "../dialogs";
import { importFile } from "../importScriptFile";
import { titlePageText } from "../titlePage";
import { TitlePageSheet } from "./TitlePageDialog";

/** Make the line with the caret (or the lines selected) an element: the toolbar's buttons. In some script in a comment or note, while it has the keyboard, there. */
export function setElementAtCaret(type: ElementType) {
  (snippetAt.peek()?.editor ?? scriptEditor)?.setElement(type);
}

/** Ctrl+A on the Script tab, wherever the keyboard is: all of the script. */
export function selectAllScript() {
  scriptEditor?.selectAll();
}

/**
 * While the page is kept as wide as the room it has (as the window or the
 * divider moves): the most it may be zoomed to. Fit keeps it filling the
 * width; side by side, or with notes or comments beside it, a page too wide for the
 * room left is kept just narrow enough, never bigger than it was. Zooming
 * by hand stops it.
 */
let fitUpTo: number | null = null;
/** The zoom this last set, or found. */
let fitAt: number | null = null;

/** The page has less room than its pane: it's side by side with the cards, or notes or comments are beside it. */
const shareRoom = () => groups.peek().length > 1 || document.querySelector(".script-scroll .side-margin") !== null;

/**
 * Still keeping the page as wide as its room. Zoomed from elsewhere since (a
 * project opened, at its own zoom), the old fit is over; sharing its room,
 * the page is kept to what's left again, never past its new zoom.
 */
function fitting() {
  const zoom = scriptZoom.peek();
  if (zoom !== fitAt) {
    fitUpTo = shareRoom() ? zoom : null;
    fitAt = zoom;
  }
  return fitUpTo !== null;
}

/** Zoom the page, keeping the spot at the middle of the view (or under the pointer) where it is. */
export function zoomScriptTo(zoom: number, at?: { x: number; y: number }) {
  fitUpTo = null;
  setZoom(zoom, at);
}

function setZoom(zoom: number, at?: { x: number; y: number }) {
  const z = clampScriptZoom(zoom);
  const scroller = document.querySelector<HTMLElement>(".script-scroll");
  const old = scriptZoom.peek();
  scriptZoom.value = z;
  fitAt = z;
  if (!scroller || z === old) return;
  const r = scroller.getBoundingClientRect();
  const px = at ? at.x - r.left : r.width / 2;
  const py = at ? at.y - r.top : r.height / 2;
  // Lay the pages out at once, to scroll (from where it was: smaller, they may not reach that far).
  const { scrollLeft, scrollTop } = scroller;
  for (const page of scroller.querySelectorAll<HTMLElement>(".screen-title-page, .script-sheet")) page.style.setProperty("--script-zoom", String(z));
  scroller.scrollLeft = ((scrollLeft + px) * z) / old - px;
  scroller.scrollTop = ((scrollTop + py) * z) / old - py;
}

/** Zoom so the page fills the width it has, and keep it so. */
function fitScript() {
  fitUpTo = MAX_SCRIPT_ZOOM;
  fitAt = scriptZoom.peek();
  refit();
}

/** The zoom at which the page (and the margins beside it) is just as wide as its pane; null if it's not showing. */
function fitZoom(): number | null {
  const scroller = document.querySelector<HTMLElement>(".script-scroll");
  const sheet = scroller?.querySelector<HTMLElement>(".script-sheet");
  if (!scroller || !sheet || scroller.clientWidth === 0) return null;
  const width = sheet.offsetWidth / scriptZoom.peek(); // at 100%
  const padding = parseFloat(getComputedStyle(scroller).paddingLeft) + parseFloat(getComputedStyle(scroller).paddingRight);
  let beside = 0;
  for (const margin of scroller.querySelectorAll<HTMLElement>(".side-margin")) {
    const style = getComputedStyle(margin);
    beside += margin.offsetWidth + (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
  }
  return Math.max(0.01, scroller.clientWidth - padding - beside) / width;
}

function refit() {
  const z = fitZoom();
  if (fitting() && z !== null) setZoom(Math.min(fitUpTo!, z));
}

/** The keyboard is going from tab to tab (← →): it stays there rather than coming into the script. */
const onTabs = () => document.activeElement?.matches('[role="tab"]:focus-visible') ?? false;

/** The space between pages on screen, and from one page's top to the next, in lines (em). */
const PAGE_GAP = 0.75;
const PAGE_STEP = PAGE.rows + PAGE_GAP;

/** Printed on a page but not typed: (MORE) under a speech the page breaks, and the name again over the rest. */
interface Aside {
  /** In lines (em) from the top of the pages. */
  top: number;
  text: string;
}

/** The rows at the top of a page that give again the name of a character whose speech went over to it. */
function nameAgain(p: Page) {
  const n = p.rows.findIndex((r) => r.kind !== "character" || r.line === p.start.line);
  return p.rows.slice(0, n < 0 ? p.rows.length : n);
}

/** Scroll the caret into sight, if it's out of it. */
function keepCaretInSight(scroller: HTMLElement) {
  const s = window.getSelection();
  if (!s?.focusNode) return;
  const at = document.createRange();
  at.setStart(s.focusNode, s.focusOffset);
  const line = (s.focusNode instanceof Element ? s.focusNode : s.focusNode.parentElement)?.closest(".ln");
  const rect = at.getClientRects()[0] ?? line?.getBoundingClientRect();
  if (!rect) return;
  const view = scroller.getBoundingClientRect();
  if (rect.top < view.top) scroller.scrollTop -= view.top - rect.top + rect.height;
  else if (rect.bottom > view.bottom) scroller.scrollTop += rect.bottom - view.bottom + rect.height;
}

/**
 * The text pushed down onto its pages where each one starts (and again
 * when it's laid out anew: a font arriving, the zoom), and what's printed
 * on them that isn't typed.
 */
function usePageLayout(pages: Page[], sheet: { current: HTMLElement | null }, scroller: { current: HTMLElement | null }): Aside[] {
  const [asides, setAsides] = useState<Aside[]>([]);
  useLayoutEffect(() => {
    const ed = scriptEditor;
    const origin = sheet.current;
    if (!ed || !origin) return;
    let height = -1;
    const layOut = () => {
      const breaks = pages.slice(1).map((p, k) => ({ line: p.start.line, at: p.start.at, top: (k + 1) * PAGE_STEP + PAGE.top + nameAgain(p).length }));
      const ends = ed.layOutPages(breaks, origin);
      if (!ends) return;
      height = ed.root.offsetHeight;
      const next: Aside[] = [];
      pages.forEach((p, i) => {
        if (i > 0) nameAgain(p).forEach((r, j) => next.push({ top: i * PAGE_STEP + PAGE.top + j, text: r.text }));
        if (p.rows.at(-1)?.kind === "more" && i < ends.length) next.push({ top: ends[i], text: "(MORE)" });
      });
      setAsides((old) => (old.length === next.length && old.every((a, i) => Math.abs(a.top - next[i].top) < 0.01 && a.text === next[i].text) ? old : next));
      // The text moved: its marks and the cards beside it go with it.
      refreshMargins();
    };
    layOut();
    // Typing that took the caret over to the next page.
    if (document.activeElement === ed.root && scroller.current) keepCaretInSight(scroller.current);
    const ro = new ResizeObserver(() => ed.root.offsetHeight !== height && layOut());
    ro.observe(ed.root);
    return () => ro.disconnect();
  }, [pages]);
  return asides;
}

export function ScriptTab() {
  const holder = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  void draftId.value;
  const script = currentDraft(board.value).script;
  const zoom = scriptZoom.value;
  // As it is on screen, empty lines and all: the text is pushed down onto these pages.
  const pages = useMemo(() => paginate(script, { emptyLines: true }), [script]);
  const margins = marginsShowing();
  const locked = isLocked(board.value);

  // First, so the editor is there for what's measured beside it.
  useLayoutEffect(() => {
    const ed = new ScriptEditor(holder.current!, {
      edit: editScript,
      undo,
      redo,
      selected: (sel) => {
        scriptSel.value = sel;
        pickAt(sel.focus);
      },
      keyDown: (e) => {
        const kind = commentKey(e);
        if (!kind) return false;
        e.preventDefault();
        startComposing(kind);
        return true;
      },
      refused: () => (notice.value = LOCKED),
    });
    ed.setLocked(isLocked(board.peek()));
    setScriptEditor(ed);
    ed.render(currentDraft(board.peek()).script);
    // Side by side with the cards being worked in, it waits for a click.
    if (tab.peek() === "script" && !onTabs()) ed.select(lastSel(), false);
    return () => {
      ed.destroy();
      if (scriptEditor === ed) {
        setScriptEditor(null);
        clearMarks();
      }
    };
  }, []);

  // Made the side being worked in, or the tabs moved about while it is (its tab dragged, Ctrl+\):
  // the keyboard comes here, the caret where it was. A click in the script puts the caret where
  // it's clicked straight after. Gone from to the cards, nothing's left selected here (words of the
  // script's, or of a comment's): Ctrl+C, Ctrl+X and Ctrl+V would still go to that, not to the cards.
  const active = tab.value === "script";
  const arrangement = groups.value;
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (!mounted.current) return void (mounted.current = true);
    const ed = scriptEditor;
    if (active) {
      if (ed && document.activeElement !== ed.root && !onTabs()) ed.select(lastSel(), false);
      return;
    }
    const s = window.getSelection();
    if (s?.anchorNode && scroller.current!.contains(s.anchorNode)) s.removeAllRanges();
  }, [active, arrangement]);

  // Side by side, a page wider than its half shrinks to fit it, and follows the divider, never
  // growing past the zoom it had (even if it fits now: the divider may move). So too with the
  // notes or comments beside it: it makes room for them, and grows back once they've gone.
  const both = groups.value.length > 1;
  const beside = margins.notes || margins.comments;
  useLayoutEffect(() => {
    if ((both || beside) && !fitting()) fitUpTo = fitAt = scriptZoom.peek();
    refit();
  }, [both, margins.notes, margins.comments]);
  useEffect(() => {
    const ro = new ResizeObserver(() => refit());
    ro.observe(scroller.current!);
    return () => ro.disconnect();
  }, []);

  // A draft locked or unlocked (or another one worked on): its text can be changed, or not.
  useLayoutEffect(() => {
    scriptEditor?.setLocked(locked);
  }, [locked]);

  // Undo, redo, another version of the file: draw it.
  useLayoutEffect(() => {
    scriptEditor?.render(script);
  }, [script]);

  // After an undo or redo, the caret goes back to where it was for that change. Only one made
  // while it's on screen: the last one before it showed again was dealt with then.
  const request = scriptCaretRequest.value;
  const handled = useRef(request);
  /** Where the view was when the caret was put somewhere (-1, just opened: nowhere yet); null once that's seen to. */
  const viewed = useRef<number | null>(-1);
  useLayoutEffect(() => {
    const ed = scriptEditor;
    if (!request || request === handled.current || !ed) return;
    handled.current = request;
    viewed.current = scroller.current!.scrollTop;
    ed.render(currentDraft(board.peek()).script);
    ed.select(request.sel ?? lastSel());
  }, [request]);

  // Last, once the lines are drawn.
  const asides = usePageLayout(pages, sheet, scroller);
  const count = Math.max(1, pages.length);

  // Opened, or gone to where the caret was put out of sight (another draft, an undo), the view has its
  // line a third of the way down, with what comes before it: not at the window's edge.
  useLayoutEffect(() => {
    const view = scroller.current!;
    const moved = viewed.current !== null && viewed.current !== view.scrollTop;
    viewed.current = null;
    const line = moved && view.querySelector(".script-text:focus .ln.current");
    if (line) view.scrollTop += line.getBoundingClientRect().top - view.getBoundingClientRect().top - view.clientHeight / 3;
  });

  // And after them, the marks on the text, and the notes and comments beside it.
  useLayoutEffect(() => refreshMargins());

  // A click on the page beside the text, or below it: the caret goes to the nearest place in it.
  const onSheetDown = (e: MouseEvent) => {
    const ed = scriptEditor;
    if (e.button !== 0 || !ed || ed.root.contains(e.target as Node)) return;
    e.preventDefault();
    ed.selectNear(e.clientX, e.clientY);
  };

  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomScriptTo(scriptZoom.value * Math.exp(-wheelPixels(e, scroller.current?.clientHeight ?? 800).y * 0.002), { x: e.clientX, y: e.clientY });
  };

  // A screenplay or project file dropped on the page: imported, as the drafts menu's Import new draft… does. (Not on a note or comment.)
  const hasFiles = (e: DragEvent) => (e.dataTransfer?.types.includes("Files") ?? false) && !(e.target instanceof Element && e.target.closest(".side-margin"));
  const onDragOver = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = "copy";
  };
  const onDrop = (e: DragEvent) => {
    const file = e.dataTransfer?.files[0];
    if (!hasFiles(e) || !file) return;
    e.preventDefault();
    void importFile(file);
  };

  return (
    <div class="script-pane" onDragOver={onDragOver} onDrop={onDrop}>
      <ScriptToolbar pages={pages} />
      <FindBar />
      <div ref={scroller} class="script-scroll" onWheel={onWheel} onScroll={() => (picker.peek()?.editor ?? completion.peek()?.editor)?.reposition()}>
        <div class="script-spread">
          <div class="script-column" data-locked={locked}>
            {showTitlePage.value && <ScreenTitlePage zoom={zoom} />}
            <div
              ref={sheet}
              class="script-sheet"
              style={{ "--script-zoom": String(zoom), minHeight: `${count * PAGE_STEP - PAGE_GAP}em` }}
              onMouseDown={onSheetDown}
            >
              <div class="screen-pages" aria-hidden="true">
                {Array.from({ length: count }, (_, i) => (
                  <div key={i} class="screen-page" style={{ top: `${i * PAGE_STEP}em` }}>
                    {i > 0 && <span class="page-number">{i + 1}.</span>}
                  </div>
                ))}
                {asides.map((a, i) => (
                  <div key={i} class="page-aside" style={{ top: `${a.top}em`, left: `${ELEMENT.character.left}ch` }}>
                    {a.text}
                  </div>
                ))}
              </div>
              {locked && (
                <div class="page-locked" aria-hidden="true">
                  <LockedIcon />
                </div>
              )}
              <div ref={holder} class="script-holder" />
            </div>
          </div>
          {(margins.notes || margins.comments) && <SideMargin />}
          {margins.notes && <NoteLines />}
          <SelectionActions />
        </div>
      </div>
      <ElementPicker />
      <CompletionList />
    </div>
  );
}

/**
 * How the toolbar is laid out: the first of these that it fits in, in as many
 * rows as it says. On one row, as long as it can be: "full", all of it;
 * "tight", Notes and Comments their icons alone and the page count without
 * "Page"; "narrow", the elements' names shortened too. Then on two, the
 * elements with a row of their own, and room again for their names; last,
 * "icons", without names, and with Notes and Comments beside them. (What each
 * looks like is in styles/script.css.) Found by trying each, not by a width,
 * as what's in the toolbar changes: the draft's name, how many notes and
 * comments, the page count.
 */
const FITS = [
  [1, "full"],
  [1, "tight"],
  [1, "narrow"],
  [2, "full"],
  [2, "tight"],
  [2, "narrow"],
  [2, "icons"],
] as const;

/** How many rows these are in: a new one starts at whatever's below the whole of what the last began with. */
function rowsOf(els: Iterable<Element>): number {
  let rows = 0;
  let bottom = -Infinity;
  for (const r of Array.from(els, (e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top)) {
    if (r.top < bottom) continue;
    rows++;
    bottom = r.bottom;
  }
  return rows;
}

function useFit(bar: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = bar.current!;
    const fit = () => {
      for (const [rows, says] of FITS) {
        el.dataset.rows = String(rows);
        el.dataset.fit = says;
        if (rowsOf(el.querySelectorAll(":scope > :not(.elements, .script-view), .elements > *, .script-view > *")) <= rows) return;
      }
    };
    fit();
    // The pane: as wide as the toolbar, and no taller or shorter for what the toolbar does.
    const resized = new ResizeObserver(fit);
    resized.observe(el.parentElement!);
    const changed = new MutationObserver(fit);
    changed.observe(el, { childList: true, characterData: true, subtree: true });
    return () => {
      resized.disconnect();
      changed.disconnect();
    };
  }, []);
}

/**
 * On two rows, Tab goes along the toolbar as it's seen, not as it's written.
 * (`reading-flow` is for this, but only Chrome has it, and it takes Notes and
 * Comments before the elements they come after when there's least room.)
 */
function useTabAsSeen(bar: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = bar.current!;
    /** What Tab stops at: as written, and as seen. */
    const stops = () => {
      const written = [...el.querySelectorAll<HTMLElement>("button:not(:disabled)")].filter((b) => b.checkVisibility());
      const at = new Map(written.map((b) => [b, b.getBoundingClientRect()]));
      const seen = [...written].sort((a, b) => {
        const [p, q] = [at.get(a)!, at.get(b)!];
        return p.bottom <= q.top ? -1 : q.bottom <= p.top ? 1 : p.left - q.left;
      });
      return { written, seen };
    };
    /** Shift+Tab was pressed outside it, and may be on its way in. */
    let comingBack = false;
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || el.dataset.rows !== "2" || el.querySelector('[role="menu"]')) return;
      if (!el.contains(document.activeElement)) {
        comingBack = e.shiftKey;
        setTimeout(() => (comingBack = false));
        return;
      }
      const { written, seen } = stops();
      const next = seen[seen.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? -1 : 1)];
      if (next) {
        e.preventDefault();
        next.focus();
      } else (e.shiftKey ? written[0] : written.at(-1)!).focus(); // the browser goes on out of it from there
    };
    const entered = (e: FocusEvent) => {
      if (!comingBack) return;
      comingBack = false;
      const { written, seen } = stops();
      if (e.target === written.at(-1)) seen.at(-1)!.focus();
    };
    window.addEventListener("keydown", tab, true);
    el.addEventListener("focusin", entered);
    return () => {
      window.removeEventListener("keydown", tab, true);
      el.removeEventListener("focusin", entered);
    };
  }, []);
}

function ScriptToolbar({ pages }: { pages: Page[] }) {
  const bar = useRef<HTMLDivElement>(null);
  useFit(bar);
  useTabAsSeen(bar);
  const lines = currentDraft(board.value).script;
  const sel = scriptSel.value;
  const line = sel ? Math.min(sel.focus.line, lines.length - 1) : 0;
  // Some script in a comment or note being written: its line's element.
  const current = snippetAt.value?.type ?? lines[sel ? Math.min(lineAt(sel), line) : line]?.type;
  const page = pages.length ? pageAt(pages, line, sel?.focus.offset) + 1 : 1;
  // A locked draft's elements can't be changed (some script in a comment being written still can).
  const locked = isLocked(board.value) && !snippetAt.value;
  return (
    <div class="script-toolbar" ref={bar}>
      <ScriptMenu />
      <DraftSwitcher />
      <div class="elements" role="toolbar" aria-label="Elements">
        {ELEMENTS.map((t, i) => (
          <button
            type="button"
            class="bar-btn"
            key={t}
            aria-pressed={current === t}
            aria-label={ELEMENT[t].name}
            title={`${ELEMENT[t].name} (Ctrl+${i + 1})`}
            disabled={locked}
            onMouseDown={keep}
            onClick={() => setElementAtCaret(t)}
          >
            <ElementIcon type={t} />
            <span class="long">{ELEMENT[t].name}</span>
            <span class="short">{ELEMENT[t].short}</span>
          </button>
        ))}
      </div>
      <div class="script-view">
        <NotesMenu />
        <CommentsMenu />
        <span class="script-pages" title="US Letter, Courier 12pt">
          {isEmptyScript(lines) ? (
            "No pages yet"
          ) : (
            <>
              <span class="long">Page </span>
              {page} of {pages.length}
            </>
          )}
        </span>
        <ZoomControls
          label="Page zoom"
          zoom={scriptZoom.value}
          zoomTo={(z) => zoomScriptTo(z)}
          fit={fitScript}
          outLabel="Zoom out"
          inLabel="Zoom in"
          fitTitle="Fit to width"
        />
        <HelpButton tab="script" />
      </div>
    </div>
  );
}

/**
 * The Script tab's own menu: what's the script's, whichever draft. What's
 * done with one draft (its title page, importing, printing, exporting) is
 * in the drafts menu.
 */
function ScriptMenu() {
  const shown = showTitlePage.value;
  return (
    <TabMenu label="Script" title="Show title page">
      <MenuCheck label="Show title page" title="On screen, before page 1: it always prints and exports" on={shown} run={() => setTitlePageShown(!shown)} />
    </TabMenu>
  );
}

/**
 * The title page, before page 1, as it prints: the title a third of the way
 * down with who wrote it, the draft and contact details at the bottom. A
 * click on it changes it.
 */
function ScreenTitlePage({ zoom }: { zoom: number }) {
  const b = board.value;
  const d = currentDraft(b);
  return (
    <button
      type="button"
      class="screen-title-page"
      aria-label="Title page"
      title={d.locked ? "The title page (the draft is locked)" : "Change the title page"}
      style={{ "--script-zoom": String(zoom) }}
      onMouseDown={keep}
      onClick={() => (d.locked ? (notice.value = LOCKED) : (titlePageOpen.value = true))}
    >
      <TitlePageSheet t={titlePageText(b.title, d.titlePage)} />
      <span class="title-page-mark">{d.locked ? <LockedIcon /> : <RenameIcon />}</span>
    </button>
  );
}

/** How tall a line of a popup is, and what's round them all (its padding and border): as in styles/script.css. */
const POPUP_LINE = 34;
const POPUP_REST = 14;
/** As many suggestions as show at once: half of one says there are more. */
const MOST_SHOWN = 7.5;

/** Below the line it's for, `lines` of it showing; above that line, if there's no room below. */
function popupStyle(at: PopupAt & { editor: ScriptEditor }, lines: number) {
  const height = lines * POPUP_LINE + POPUP_REST;
  const place = { "--x": `${at.x}px`, maxHeight: `${height}px` };
  if (at.y + 4 + height < window.innerHeight) return { ...place, top: `${at.y + 4}px` };
  const line = parseFloat(getComputedStyle(at.editor.root).lineHeight);
  return { ...place, bottom: `${window.innerHeight - at.y + line + 4}px`, transformOrigin: "24px 100%" };
}

/** Enter on an empty line: choose what it is, by its letter. */
function ElementPicker() {
  const p = picker.value;
  if (!p) return null;
  return (
    <ul class="script-popup element-picker" role="listbox" aria-label="Element" style={popupStyle(p, ELEMENTS.length)}>
      {ELEMENTS.map((t, i) => (
        <li
          key={t}
          role="option"
          aria-selected={i === p.active}
          onMouseDown={(e) => {
            e.preventDefault();
            p.editor.pick(t);
          }}
        >
          <kbd class="key">{ELEMENT[t].key}</kbd>
          <ElementIcon type={t} />
          {ELEMENT[t].name}
        </li>
      ))}
    </ul>
  );
}

/** Ways to finish the line being typed. */
function CompletionList() {
  const c = completion.value;
  const list = useRef<HTMLUListElement>(null);
  // Going down (or round) it with the arrow keys: the one that would be put in stays in sight.
  useLayoutEffect(() => {
    list.current?.children[c?.active ?? 0]?.scrollIntoView({ block: "nearest" });
  }, [c?.active]);
  if (!c) return null;
  return (
    <ul ref={list} class="script-popup completions" role="listbox" aria-label="Suggestions" style={popupStyle(c, Math.min(c.items.length, MOST_SHOWN))}>
      {c.items.map((item, i) => (
        <li
          key={item}
          role="option"
          aria-selected={i === c.active}
          onMouseDown={(e) => {
            e.preventDefault();
            c.editor.accept(i, true);
          }}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
