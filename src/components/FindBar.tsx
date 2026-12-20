// Ctrl+F on the Script tab: a bar under the toolbar to find text in the
// script. Every place it's found is marked on the page, the one being looked
// at more strongly; Enter goes on to the next, Shift+Enter back, and Esc
// closes the bar with that one selected. See SCOPE.md, "Finding text".

import { signal } from "@preact/signals";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { board, currentDraft, scriptSel } from "../store";
import { caretAt, clampSel, isCollapsed, ordered, type Pos } from "../script";
import { findIn, firstFrom, type Found } from "../find";
import { scriptEditor } from "../scriptHandle";
import { afterLayout, refreshMargins } from "./margins";
import type { ScriptEditor } from "../scriptEditor";

export const findOpen = signal(false);
export const findQuery = signal("");
/** Which of the places found is being looked at. */
const findAt = signal(0);
/** Where the caret was when looking started: the first place found after it is the first looked at. */
let findFrom: Pos | null = null;
/** Asked to have the keyboard (Ctrl+F again, with the bar already open). */
const focusRequest = signal(0);

/** Open the bar (or, open, go to it), looking for the text selected in a line if there is some. */
export function openFind() {
  const ed = scriptEditor;
  const sel = ed?.selection() ?? scriptSel.peek();
  if (sel && !isCollapsed(sel) && sel.anchor.line === sel.focus.line) {
    const [s, e] = ordered(sel);
    const text = currentDraft().script[s.line]?.text.slice(s.offset, e.offset) ?? "";
    if (text.trim()) findQuery.value = text;
  }
  findFrom = sel ? ordered(sel)[0] : null;
  findAt.value = Math.max(0, firstFrom(findIn(currentDraft().script, findQuery.peek()), findFrom));
  findOpen.value = true;
  focusRequest.value++;
}

/** Close the bar: the place being looked at is selected in the script (or the caret goes back where it was). */
export function closeFind(select = true) {
  const found = findIn(currentDraft().script, findQuery.peek());
  const f = found[findAt.peek()];
  findOpen.value = false;
  refreshMargins();
  const ed = scriptEditor;
  if (!ed || !select) return;
  if (f) ed.select({ anchor: { line: f.line, offset: f.from }, focus: { line: f.line, offset: f.to } });
  else ed.select(clampSel(ed.lines, scriptSel.peek() ?? caretAt(0, 0)));
}

const highlights = typeof CSS !== "undefined" && "highlights" in CSS ? CSS.highlights : null;

/** Mark every place found, the one being looked at more strongly. */
function markFound(ed: ScriptEditor) {
  if (!highlights) return;
  const found = findOpen.peek() ? findIn(ed.lines, findQuery.peek()) : [];
  const at = Math.min(findAt.peek(), found.length - 1);
  const others: Range[] = [];
  const current: Range[] = [];
  found.forEach((f, i) => {
    const r = ed.rangeOf({ line: f.line, offset: f.from }, { line: f.line, offset: f.to });
    if (r) (i === at ? current : others).push(r);
  });
  if (others.length) highlights.set("scenery-find", new Highlight(...others));
  else highlights.delete("scenery-find");
  if (current.length) highlights.set("scenery-find-current", new Highlight(...current));
  else highlights.delete("scenery-find-current");
}

/** Scroll the place being looked at into sight, if it's out of it. */
function reveal(f: Found | undefined) {
  const ed = scriptEditor;
  const scroller = document.querySelector<HTMLElement>(".script-scroll");
  if (!f || !ed || !scroller) return;
  const rect = ed.rangeOf({ line: f.line, offset: f.from }, { line: f.line, offset: f.to })?.getBoundingClientRect();
  if (!rect) return;
  const view = scroller.getBoundingClientRect();
  if (rect.top < view.top + 8 || rect.bottom > view.bottom - 8) scroller.scrollTop += rect.top - view.top - view.height / 3;
  const left = rect.left - view.left;
  if (left < 0 || rect.right > view.right) scroller.scrollLeft += left - view.width / 3;
}

export function FindBar() {
  const input = useRef<HTMLInputElement>(null);
  const open = findOpen.value;
  const query = findQuery.value;
  const script = currentDraft(board.value).script;
  const found = findIn(script, query);
  const at = found.length ? Math.min(findAt.value, found.length - 1) : -1;

  useEffect(() => afterLayout(markFound), []);
  // Marked afresh whenever what's found, or which is looked at, changes.
  useLayoutEffect(() => {
    refreshMargins();
  }, [open, query, at, script]);
  const asked = focusRequest.value;
  useLayoutEffect(() => {
    if (!open) return;
    input.current?.focus();
    input.current?.select();
  }, [open, asked]);
  useEffect(
    () => () => {
      highlights?.delete("scenery-find");
      highlights?.delete("scenery-find-current");
    },
    [],
  );

  if (!open) return null;

  const go = (step: 1 | -1) => {
    if (!found.length) return;
    const next = (at + step + found.length) % found.length;
    findAt.value = next;
    reveal(found[next]);
  };

  return (
    <div class="find-bar" role="search" aria-label="Find in the script">
      <input
        ref={input}
        type="search"
        class="find-input"
        placeholder="Find in the script"
        aria-label="Find"
        value={query}
        spellcheck={false}
        onInput={(e) => {
          const q = (e.currentTarget as HTMLInputElement).value;
          findQuery.value = q;
          const i = firstFrom(findIn(currentDraft().script, q), findFrom);
          findAt.value = Math.max(0, i);
          reveal(findIn(currentDraft().script, q)[i]);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeFind();
          }
        }}
      />
      <span class="find-count" aria-live="polite">
        {query ? (found.length ? `${at + 1} of ${found.length}` : "Not found") : ""}
      </span>
      <button type="button" aria-label="Previous" title="Previous (Shift+Enter)" disabled={found.length === 0} onClick={() => go(-1)}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button type="button" aria-label="Next" title="Next (Enter)" disabled={found.length === 0} onClick={() => go(1)}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button type="button" aria-label="Close" title="Close (Esc)" onClick={() => closeFind()}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  );
}
