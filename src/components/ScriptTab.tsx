import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, editScript, groups, redo, scriptCaretRequest, scriptSel, scriptZoom, tab, undo } from "../store";
import { ELEMENT, ELEMENTS, caretAt, clampSel, type ElementType, type Script } from "../script";
import { ScriptEditor, completion, picker, type PopupAt } from "../scriptEditor";
import { pageAt, paginate, type Page } from "../paginate";
import { MAX_SCRIPT_ZOOM, clampScriptZoom, wheelPixels } from "../geometry";
import { ZoomControls } from "./ZoomControls";
import { ElementIcon } from "./ElementIcon";
import { importScriptFile } from "../importScript";

/** The editor on the Script tab, while it's showing. */
let editor: ScriptEditor | null = null;

/** Make the line with the caret (or the lines selected) an element: the toolbar's buttons. */
export function setElementAtCaret(type: ElementType) {
  editor?.setElement(type);
}

/** Ctrl+A on the Script tab, wherever the keyboard is: all of the script. */
export function selectAllScript() {
  editor?.selectAll();
}

/**
 * While the page is kept as wide as the room it has (as the window or the
 * divider moves): the most it may be zoomed to. Fit keeps it filling the
 * width; side by side, a page too wide for its half is kept just narrow
 * enough, never bigger than it was. Zooming by hand stops it.
 */
let fitUpTo: number | null = null;
/** The zoom this last set, or found. */
let fitAt: number | null = null;

/**
 * Still keeping the page as wide as its room. Zoomed from elsewhere since (a
 * project opened, at its own zoom), the old fit is over; side by side, the
 * page is kept to its half again, never past its new zoom.
 */
function fitting() {
  const zoom = scriptZoom.peek();
  if (zoom !== fitAt) {
    fitUpTo = groups.peek().length > 1 ? zoom : null;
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

/** The zoom at which the page is just as wide as its pane; null if it's not showing. */
function fitZoom(): number | null {
  const scroller = document.querySelector<HTMLElement>(".script-scroll");
  const sheet = scroller?.querySelector<HTMLElement>(".script-sheet");
  if (!scroller || !sheet || scroller.clientWidth === 0) return null;
  const width = sheet.offsetWidth / scriptZoom.peek(); // at 100%
  const padding = parseFloat(getComputedStyle(scroller).paddingLeft) + parseFloat(getComputedStyle(scroller).paddingRight);
  return (scroller.clientWidth - padding) / width;
}

function refit() {
  const z = fitZoom();
  if (fitting() && z !== null) setZoom(Math.min(fitUpTo!, z));
}

/** The keyboard is going from tab to tab (← →): it stays there rather than coming into the script. */
const onTabs = () => document.activeElement?.matches('[role="tab"]:focus-visible') ?? false;

/**
 * The script's pages, worked out again a moment after typing stops (it's
 * quick, but there's no need to on every key).
 */
function usePages(script: Script): Page[] {
  const [pages, setPages] = useState<{ script: Script; pages: Page[] }>(() => ({ script, pages: paginate(script) }));
  useEffect(() => {
    if (pages.script === script) return;
    const t = setTimeout(() => setPages({ script, pages: paginate(script) }), 150);
    return () => clearTimeout(t);
  }, [script]);
  return pages.pages;
}

interface Mark {
  top: number;
  page: number;
}

/** Where each new page starts beside the text: a line across the page, its number in the margin. */
function useMarks(pages: Page[], zoom: number): Mark[] {
  const [marks, setMarks] = useState<Mark[]>([]);
  useLayoutEffect(() => {
    const ed = editor;
    if (!ed) return;
    const measure = () => {
      const rowHeight = parseFloat(getComputedStyle(ed.root).lineHeight) || 16;
      const next: Mark[] = [];
      pages.forEach((p, i) => {
        if (i === 0) return;
        const el = ed.lineElement(p.start.line);
        if (!el) return;
        const top = p.start.row > 0 ? el.offsetTop + p.start.row * rowHeight : el.offsetTop - (parseFloat(getComputedStyle(el).marginTop) || 0) / 2;
        next.push({ top: Math.round(top), page: i + 1 });
      });
      setMarks((old) => (old.length === next.length && old.every((m, i) => m.top === next[i].top && m.page === next[i].page) ? old : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ed.root);
    return () => ro.disconnect();
  }, [pages, zoom]);
  return marks;
}

export function ScriptTab() {
  const holder = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const script = board.value.script;
  const zoom = scriptZoom.value;
  const pages = usePages(script);

  // First, so the editor is there for what's measured beside it.
  useLayoutEffect(() => {
    const ed = new ScriptEditor(holder.current!, {
      edit: editScript,
      undo,
      redo,
      selected: (sel) => (scriptSel.value = sel),
    });
    editor = ed;
    ed.render(board.peek().script);
    // Side by side with the cards being worked in, it waits for a click.
    if (tab.peek() === "script" && !onTabs()) ed.select(clampSel(ed.lines, scriptSel.peek() ?? caretAt(0, 0)));
    return () => {
      ed.destroy();
      if (editor === ed) editor = null;
    };
  }, []);
  const marks = useMarks(pages, zoom);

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
  // growing past the zoom it had (even if it fits now: the divider may move).
  const both = groups.value.length > 1;
  useLayoutEffect(() => {
    if (both && !fitting()) fitUpTo = fitAt = scriptZoom.peek();
    refit();
  }, [both]);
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
    editor.render(board.peek().script);
    editor.select(clampSel(editor.lines, request.sel ?? scriptSel.peek() ?? caretAt(0, 0)));
  }, [request]);

  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomScriptTo(scriptZoom.value * Math.exp(-wheelPixels(e, scroller.current?.clientHeight ?? 800).y * 0.002), { x: e.clientX, y: e.clientY });
  };

  // A screenplay file dropped on the page: imported, in place of the script.
  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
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
      <div ref={scroller} class="script-scroll" onWheel={onWheel} onScroll={() => editor?.reposition()}>
        <div class="script-sheet" style={{ "--script-zoom": String(zoom) }}>
          <div ref={holder} class="script-holder" />
          <div class="page-marks" aria-hidden="true">
            {marks.map((m) => (
              <div key={m.page} class="page-mark" style={{ top: `${m.top}px` }}>
                <span>{m.page}.</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <ElementPicker />
      <CompletionList />
    </div>
  );
}

function ScriptToolbar({ pages }: { pages: Page[] }) {
  const lines = board.value.script;
  const sel = scriptSel.value;
  const line = sel ? Math.min(sel.focus.line, lines.length - 1) : 0;
  const current = lines[line]?.type;
  const page = pages.length ? pageAt(pages, line) + 1 : 1;
  return (
    <div class="script-toolbar">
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
            editor?.pick(t);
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
            editor?.accept(i, true);
          }}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
