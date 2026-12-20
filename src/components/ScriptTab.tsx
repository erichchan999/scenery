import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { board, currentDraft, draftId, editScript, groups, redo, scriptCaretRequest, scriptSel, scriptZoom, showNotes, tab, undo } from "../store";
import { ELEMENT, ELEMENTS, PAGE, caretAt, clampSel, type ElementType } from "../script";
import { ScriptEditor, completion, picker, type PopupAt } from "../scriptEditor";
import { setScriptEditor } from "../scriptHandle";
import { commentKey } from "../dom";
import { CommentMargin, CommentsMenu, SelectionActions } from "./Comments";
import { ElementNoteButton, NoteLines, NoteMargin, NotesMenu } from "./Notes";
import { clearMarks, marginsShowing, pickAt, refreshMargins, startComposing } from "./margins";
import { snippetAt } from "./Body";
import { DraftSwitcher } from "./Drafts";
import { pageAt, paginate, type Page } from "../paginate";
import { MAX_SCRIPT_ZOOM, clampScriptZoom, wheelPixels } from "../geometry";
import { ZoomControls } from "./ZoomControls";
import { ElementIcon } from "./ElementIcon";
import { importScriptFile } from "../importScript";

/** The editor on the Script tab, while it's showing. */
let editor: ScriptEditor | null = null;

/** Make the line with the caret (or the lines selected) an element: the toolbar's buttons. In some script in a comment or note, while it has the keyboard, there. */
export function setElementAtCaret(type: ElementType) {
  (snippetAt.peek()?.editor ?? editor)?.setElement(type);
}

/** Ctrl+A on the Script tab, wherever the keyboard is: all of the script. */
export function selectAllScript() {
  editor?.selectAll();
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
const shareRoom = () => groups.peek().length > 1 || document.querySelector(".script-scroll :is(.comment-margin, .note-margin)") !== null;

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
  const sheet = scroller.querySelector<HTMLElement>(".script-sheet");
  if (sheet) sheet.style.setProperty("--script-zoom", String(z)); // lay it out at once, to scroll
  scroller.scrollLeft = ((scroller.scrollLeft + px) * z) / old - px;
  scroller.scrollTop = ((scroller.scrollTop + py) * z) / old - py;
}

/** Zoom so the page fills the width it has, and keep it so. */
export function fitScript() {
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
  for (const margin of scroller.querySelectorAll<HTMLElement>(".comment-margin, .note-margin")) {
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
    const ed = editor;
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
  const pages = useMemo(() => paginate(script), [script]);
  const margins = marginsShowing();
  // Beside each element, as the pointer's over it: a button for a note on it.
  const showNotesButton = showNotes.value;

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
    });
    editor = ed;
    setScriptEditor(ed);
    ed.render(currentDraft(board.peek()).script);
    // Side by side with the cards being worked in, it waits for a click.
    if (tab.peek() === "script" && !onTabs()) ed.select(clampSel(ed.lines, scriptSel.peek() ?? caretAt(0, 0)));
    return () => {
      ed.destroy();
      if (editor === ed) {
        editor = null;
        setScriptEditor(null);
        clearMarks();
      }
    };
  }, []);

  // Made the side being worked in, or the tabs moved about while it is (its tab dragged, Ctrl+\):
  // the keyboard comes here, the caret where it was. A click in the script puts the caret where
  // it's clicked straight after.
  const active = tab.value === "script";
  const arrangement = groups.value;
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (!mounted.current) return void (mounted.current = true);
    if (active && editor && document.activeElement !== editor.root && !onTabs()) editor.select(clampSel(editor.lines, scriptSel.peek() ?? caretAt(0, 0)), false);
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

  // Undo, redo, another version of the file: draw it.
  useLayoutEffect(() => {
    editor?.render(script);
  }, [script]);

  // After an undo or redo, the caret goes back to where it was for that change. Only one made
  // while it's on screen: the last one before it showed again was dealt with then.
  const request = scriptCaretRequest.value;
  const handled = useRef(request);
  useLayoutEffect(() => {
    if (!request || request === handled.current || !editor) return;
    handled.current = request;
    editor.render(currentDraft(board.peek()).script);
    editor.select(clampSel(editor.lines, request.sel ?? scriptSel.peek() ?? caretAt(0, 0)));
  }, [request]);

  // Last, once the lines are drawn.
  const asides = usePageLayout(pages, sheet, scroller);
  const count = Math.max(1, pages.length);

  // And after them, the marks on the text, and the notes and comments beside it.
  useLayoutEffect(() => refreshMargins());

  // A click on the page beside the text, or below it: the caret goes to the nearest place in it.
  const onSheetDown = (e: MouseEvent) => {
    if (e.button !== 0 || !editor || editor.root.contains(e.target as Node)) return;
    e.preventDefault();
    editor.selectNear(e.clientX, e.clientY);
  };

  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomScriptTo(scriptZoom.value * Math.exp(-wheelPixels(e, scroller.current?.clientHeight ?? 800).y * 0.002), { x: e.clientX, y: e.clientY });
  };

  // A screenplay file dropped on the page: imported, in place of the script. (Not on a note or comment.)
  const hasFiles = (e: DragEvent) => (e.dataTransfer?.types.includes("Files") ?? false) && !(e.target instanceof Element && e.target.closest(".comment-margin, .note-margin"));
  const onDragOver = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = "copy";
  };
  const onDrop = (e: DragEvent) => {
    const file = e.dataTransfer?.files[0];
    if (!hasFiles(e) || !file) return;
    e.preventDefault();
    void importScriptFile(file);
  };

  return (
    <div class="script-pane" onDragOver={onDragOver} onDrop={onDrop}>
      <ScriptToolbar pages={pages} />
      <div ref={scroller} class="script-scroll" onWheel={onWheel} onScroll={() => (picker.peek()?.editor ?? completion.peek()?.editor)?.reposition()}>
        <div class="script-spread">
        {margins.notes && <NoteMargin />}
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
          <div ref={holder} class="script-holder" />
        </div>
        {margins.comments && <CommentMargin />}
        {margins.notes && <NoteLines />}
        {showNotesButton && <ElementNoteButton />}
        <SelectionActions />
        </div>
      </div>
      <ElementPicker />
      <CompletionList />
    </div>
  );
}

function ScriptToolbar({ pages }: { pages: Page[] }) {
  const lines = currentDraft(board.value).script;
  const sel = scriptSel.value;
  const line = sel ? Math.min(sel.focus.line, lines.length - 1) : 0;
  // Some script in a comment or note being written: its line's element.
  const current = snippetAt.value?.type ?? lines[line]?.type;
  const page = pages.length ? pageAt(pages, line, sel?.focus.offset) + 1 : 1;
  return (
    <div class="script-toolbar">
      <DraftSwitcher />
      <div class="elements" role="toolbar" aria-label="Elements">
        {ELEMENTS.map((t, i) => (
          <button
            type="button"
            key={t}
            aria-pressed={current === t}
            aria-label={ELEMENT[t].name}
            title={`${ELEMENT[t].name} (Ctrl+${i + 1})`}
            // Keep the keyboard in the script.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setElementAtCaret(t)}
          >
            <ElementIcon type={t} />
            <span class="long">{ELEMENT[t].name}</span>
            <span class="short">{ELEMENT[t].short}</span>
          </button>
        ))}
      </div>
      {/* Where it's narrow, these go under the elements together. */}
      <div class="script-view">
        <NotesMenu />
        <CommentsMenu />
        <span class="script-pages" title="US Letter, Courier 12pt">
          {pages.length === 0 ? (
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
      </div>
    </div>
  );
}

/** Below the spot it's for; above it, if there's no room below. */
function popupStyle(at: PopupAt, height: number) {
  const below = at.y + 4 + height < window.innerHeight;
  return below ? { left: `${at.x}px`, top: `${at.y + 4}px` } : { left: `${at.x}px`, bottom: `${window.innerHeight - at.y + 24}px` };
}

/** Enter on an empty line: choose what it is, by its letter. */
function ElementPicker() {
  const p = picker.value;
  if (!p) return null;
  return (
    <ul class="script-popup element-picker" role="listbox" aria-label="Element" style={popupStyle(p, 7 * 30 + 8)}>
      {ELEMENTS.map((t, i) => (
        <li
          key={t}
          role="option"
          aria-selected={i === p.active}
          class={i === p.active ? "active" : ""}
          onMouseDown={(e) => {
            e.preventDefault();
            p.editor.pick(t);
          }}
        >
          <kbd>{ELEMENT[t].key}</kbd>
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
  if (!c) return null;
  return (
    <ul class="script-popup completions" role="listbox" aria-label="Suggestions" style={popupStyle(c, Math.min(c.items.length, 8) * 26 + 8)}>
      {c.items.map((item, i) => (
        <li
          key={item}
          role="option"
          aria-selected={i === c.active}
          class={i === c.active ? "active" : ""}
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
