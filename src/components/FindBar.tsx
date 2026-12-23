// Ctrl+F on the Script tab: a panel over the top right of the page to find
// text in the script. Every place it's found is marked on the page, the one
// being looked at more strongly (and never left under the panel); Enter goes
// on to the next, Shift+Enter back, and Esc closes the panel with that one
// selected. See SCOPE.md, "Finding text".

import { effect, signal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";
import { board, currentDraft, opened, scriptSel } from "../store";
import { isCollapsed, ordered, type Pos } from "../script";
import { findIn, firstFrom, type Found } from "../find";
import { lastSel, scriptEditor } from "../scriptHandle";
import { afterLayout, refreshMargins } from "./margins";
import { composing, highlight } from "../dom";
import type { ScriptEditor } from "../scriptEditor";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, SearchIcon } from "./icons";

const findOpen = signal(false);
const findQuery = signal("");
/** Which of the places found is being looked at (see `lookedAt`). */
const findAt = signal(0);
/** Where the caret was when looking started: the first place found after it is the first looked at. */
let findFrom: Pos | null = null;
/** Asked to have the keyboard (Ctrl+F again, with the panel already open). */
const focusRequest = signal(0);

/** The place being looked at, by its number: the last, if there are fewer now than there were (the script's changed, or it's another draft's); -1 if there are none. */
const lookedAt = (found: readonly Found[], at: number) => Math.min(at, found.length - 1);

// Left open in a project, it isn't in the next one opened.
effect(() => {
  void opened.value;
  findOpen.value = false;
});

/** Open the panel (or, open, go to it), looking for the text selected in a line if there is some. */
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

/** Close the panel: the place being looked at is selected in the script (or the caret goes back where it was). */
function closeFind() {
  const found = findIn(currentDraft().script, findQuery.peek());
  const f = found[lookedAt(found, findAt.peek())];
  findOpen.value = false;
  refreshMargins();
  const ed = scriptEditor;
  if (!ed) return;
  if (f) ed.select({ anchor: { line: f.line, offset: f.from }, focus: { line: f.line, offset: f.to } });
  else ed.select(lastSel());
}

/** Mark every place found, the one being looked at more strongly. */
function markFound(ed: ScriptEditor) {
  const found = findOpen.peek() ? findIn(ed.lines, findQuery.peek()) : [];
  const at = lookedAt(found, findAt.peek());
  const others: Range[] = [];
  const current: Range[] = [];
  found.forEach((f, i) => {
    const r = ed.rangeOf({ line: f.line, offset: f.from }, { line: f.line, offset: f.to });
    if (r) (i === at ? current : others).push(r);
  });
  highlight("scenery-find", others);
  highlight("scenery-find-current", current);
}

/** Scroll the place being looked at into sight, if it's out of it or up where the panel is; `uncover`: only if it's there. */
function reveal(f: Found | undefined, uncover = false) {
  const ed = scriptEditor;
  const scroller = document.querySelector<HTMLElement>(".script-scroll");
  if (!f || !ed || !scroller) return;
  const rect = ed.rangeOf({ line: f.line, offset: f.from }, { line: f.line, offset: f.to })?.getBoundingClientRect();
  if (!rect) return;
  const view = scroller.getBoundingClientRect();
  // As far down as the panel reaches (see styles/script.css).
  const covered = parseFloat(getComputedStyle(scroller).scrollPaddingTop);
  if (uncover && (rect.bottom < view.top || rect.top > view.top + covered)) return;
  if (rect.top < view.top + covered || rect.bottom > view.bottom - 8) scroller.scrollTop += rect.top - view.top - Math.max(view.height / 3, covered);
  const left = rect.left - view.left;
  if (left < 0 || rect.right > view.right) scroller.scrollLeft += left - view.width / 3;
}

export function FindBar() {
  const input = useRef<HTMLInputElement>(null);
  const open = findOpen.value;
  const query = findQuery.value;
  const script = currentDraft(board.value).script;
  const found = findIn(script, query);
  const at = lookedAt(found, findAt.value);

  // Here before anything's marked, so left open while the cards are looked at, it has its places marked
  // on coming back; and gone with the page, not after the next paint, when that's back already.
  useLayoutEffect(() => {
    const stop = afterLayout(markFound);
    return () => {
      stop();
      highlight("scenery-find");
      highlight("scenery-find-current");
    };
  }, []);
  // Marked afresh whenever what's found, or which is looked at, changes.
  useLayoutEffect(() => {
    refreshMargins();
  }, [open, query, at, script]);
  const asked = focusRequest.value;
  useLayoutEffect(() => {
    if (!open) return;
    input.current?.focus();
    input.current?.select();
    reveal(found[at], true);
  }, [open, asked]);

  if (!open) return null;

  const go = (step: 1 | -1) => {
    if (!found.length) return;
    const next = (at + step + found.length) % found.length;
    findAt.value = next;
    reveal(found[next]);
  };

  return (
    <div
      class="find-bar"
      role="search"
      aria-label="Find in the script"
      onMouseDown={(e) => e.target !== input.current && e.preventDefault()} // the keyboard stays in the box, for another word
      onKeyDown={(e) => {
        if (e.key !== "Escape" || composing(e)) return;
        e.preventDefault();
        e.stopPropagation();
        closeFind();
      }}
    >
      <label class="find-field">
        <SearchIcon />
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
            if (e.key !== "Enter" || composing(e)) return;
            e.preventDefault();
            go(e.shiftKey ? -1 : 1);
          }}
        />
        <span class={query && !found.length ? "find-count none" : "find-count"} aria-live="polite">
          {query ? (found.length ? `${at + 1} of ${found.length}` : "Not found") : ""}
        </span>
      </label>
      <button type="button" class="icon-btn small" aria-label="Previous" title="Previous (Shift+Enter)" disabled={found.length === 0} onClick={() => go(-1)}>
        <ChevronUpIcon />
      </button>
      <button type="button" class="icon-btn small" aria-label="Next" title="Next (Enter)" disabled={found.length === 0} onClick={() => go(1)}>
        <ChevronDownIcon />
      </button>
      <button type="button" class="icon-btn small find-close" aria-label="Close" title="Close (Esc)" onClick={() => closeFind()}>
        <CloseIcon />
      </button>
    </div>
  );
}
