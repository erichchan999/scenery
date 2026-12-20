// The Script tab's notes: the writer's own, in the margin left of the page,
// each with a dotted line from what it's on (some of the text, or a whole
// element) to its card. A note can say anything a comment can (text, some
// script, pictures, a song on Spotify), and can be commented on. See
// SCOPE.md, "Notes".

import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { activeComment, activeNote, addNote, board, composer, currentDraft, deleteNote, editNote, setShown, showComments, showNotes, type Composer } from "../store";
import { isDetached, isOpen, notesByPlace } from "../drafts";
import { isEmptyBody } from "../blocks";
import { ELEMENT, caretAt, type Pos } from "../script";
import type { ScriptEditor } from "../scriptEditor";
import { scriptEditor } from "../scriptHandle";
import type { Block, Draft, Note } from "../model";
import { BodyEditor, BodyView, keep, postKeys } from "./Body";
import { CommentIcon, NoteIcon } from "./icons";
import { MarginMenu, MenuAction, MenuCheck, MoreMenu } from "./Comments";
import { NEW, afterLayout, backToScript, layOutCards, onWhat, refreshMargins, setLayout, startCommentOn, startComposing, startNoteOn } from "./margins";

/** What a note's card says it's on: "On the scene heading", "On “vault door”". */
function NoteHead({ n, children }: { n: { element: boolean; from: Pos; quote: string }; children?: JSX.Element | (JSX.Element | false | null)[] | false | null }) {
  return (
    <header class="note-head">
      <NoteIcon />
      <span class="note-on">On {onWhat(n)}</span>
      {children}
    </header>
  );
}

/** A new note being written. */
function NewNote({ pending }: { pending: Composer }) {
  const [body, setBody] = useState<Block[]>([]);
  const ready = !isEmptyBody(body);
  const post = () => {
    if (!ready) return;
    addNote(pending.from, pending.to, pending.element, body);
    backToScript(caretAt(pending.to.line, pending.to.offset));
  };
  const cancel = () => {
    composer.value = null;
    backToScript(pending.element ? caretAt(pending.from.line, 0) : { anchor: pending.from, focus: pending.to });
  };
  return (
    <article class="note-card active composing" data-id={NEW} aria-label="New note" onKeyDownCapture={postKeys(post, cancel)}>
      <NoteHead n={{ element: pending.element, from: pending.from, quote: currentDraft().script[pending.from.line] ? textOf(pending) : "" }} />
      <BodyEditor initial={[]} set={setBody} placeholder="Note: a picture, a song, an idea…" label="Note" focus />
      <div class="comment-actions">
        <button type="button" class="primary" disabled={!ready} title="Ctrl+Enter" onClick={post}>
          Add note
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </article>
  );
}

/** The text a note being written is on. */
function textOf(p: { from: Pos; to: Pos }): string {
  const lines = currentDraft().script;
  if (p.from.line === p.to.line) return lines[p.from.line]?.text.slice(p.from.offset, p.to.offset) ?? "";
  return [lines[p.from.line]?.text.slice(p.from.offset) ?? "", lines[p.to.line]?.text.slice(0, p.to.offset) ?? ""].join(" … ");
}

function NoteCard({ n, d, active }: { n: Note; d: Draft; active: boolean }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState<Block[]>([]);
  const comments = d.comments.filter((c) => c.note === n.id);
  const open = comments.filter(isOpen).length;
  const commented = comments.some((c) => c.id === activeComment.value);
  const detached = isDetached(n);
  const save = () => {
    if (isEmptyBody(body)) return;
    editNote(n.id, body);
    setEditing(false);
  };
  const remove = () => {
    const k = comments.length;
    if (k && !confirm(`Delete this note and the ${k === 1 ? "comment" : `${k} comments`} on it? Ctrl+Z puts them back.`)) return;
    deleteNote(n.id);
  };
  const classes = ["note-card", active && "active", commented && "commented"].filter(Boolean).join(" ");
  return (
    <article
      class={classes}
      data-id={n.id}
      aria-label="Note"
      onPointerDown={() => {
        if (activeNote.peek() !== n.id) activeNote.value = n.id;
      }}
    >
      <NoteHead n={n}>
        {comments.length > 0 && (
          <button
            type="button"
            class="note-comments"
            title={open ? `${open} open comment${open === 1 ? "" : "s"} on it` : "Comments on it"}
            aria-label={`Comments on this note: ${comments.length}`}
            onClick={() => {
              if (!showComments.peek()) setShown({ comments: true });
              activeComment.value = (comments.find(isOpen) ?? comments[0]).id;
            }}
          >
            <CommentIcon />
            {comments.length}
          </button>
        )}
        <MoreMenu
          label="More for this note"
          items={[
            [
              "Edit",
              () => {
                setBody(n.body.slice());
                setEditing(true);
              },
            ],
            ["Comment", () => startCommentOn(n.id)],
            ["Delete", remove],
          ]}
        />
      </NoteHead>
      {editing ? (
        <div class="comment-edit" onKeyDownCapture={postKeys(save, () => setEditing(false))}>
          <BodyEditor initial={n.body} set={setBody} placeholder="Note" label="Note" focus />
          <div class="comment-actions">
            <button type="button" class="primary" disabled={isEmptyBody(body)} onClick={save}>
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <BodyView body={n.body} />
      )}
      {detached && <p class="comment-gone">{n.quote ? `What it was on is gone: “${n.quote.length > 80 ? `${n.quote.slice(0, 79)}…` : n.quote}”` : "What it was on is gone."}</p>}
    </article>
  );
}

/** Where a note's line starts on the page, in window coordinates: the left of what it's on, halfway down its first line. Null if it's on nothing, or that isn't drawn. */
function anchorPoint(ed: ScriptEditor, n: { from: Pos; to: Pos; element: boolean }): { x: number; y: number } | null {
  if (isDetached(n)) return null;
  const r = ed.rangeOf(n.from, n.element ? n.from : n.to);
  const rect = r && Array.from(r.getClientRects()).find((x) => x.height > 0);
  const line = ed.root.children[n.from.line] as HTMLElement | undefined;
  const box = line?.getBoundingClientRect();
  if (n.element || !rect) {
    if (!box) return null;
    const h = rect?.height || parseFloat(getComputedStyle(ed.root).lineHeight) || 16;
    return { x: box.left, y: (rect?.top ?? box.top) + h / 2 };
  }
  return { x: rect.left, y: rect.top + rect.height / 2 };
}

/** The margin left of the page: a card for each note, level with what it's on. */
export function NoteMargin() {
  const d = currentDraft(board.value);
  const notes = d.notes.slice().sort(notesByPlace);
  const active = activeNote.value;
  const pending = composer.value?.kind === "note" ? composer.value : null;
  const ref = useRef<HTMLElement>(null);
  const watch = useRef<ResizeObserver | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    setLayout("notes", (ed) => {
      const draft = currentDraft(board.peek());
      const byId = new Map(draft.notes.map((x) => [x.id, x]));
      const now = composer.peek();
      const placed = Array.from(el.querySelectorAll<HTMLElement>(":scope > .note-card"), (card) => {
        const id = card.dataset.id ?? "";
        const n = id === NEW ? (now?.kind === "note" ? now : null) : byId.get(id);
        return { card, id, y: n ? ed.topOf(n.from) : null };
      });
      layOutCards(el, placed, now?.kind === "note" ? NEW : activeNote.peek());
    });
    watch.current = new ResizeObserver(() => refreshMargins());
    return () => {
      watch.current?.disconnect();
      setLayout("notes", null);
    };
  }, []);

  useLayoutEffect(() => {
    const ro = watch.current!;
    ro.disconnect();
    for (const card of ref.current!.children) ro.observe(card);
    refreshMargins();
  });

  const cards: JSX.Element[] = notes.map((n) => <NoteCard key={n.id} n={n} d={d} active={n.id === active} />);
  if (pending) {
    const at = notes.findIndex((n) => notesByPlace(n, { ...n, from: pending.from, to: pending.to, at: "\uffff" }) > 0);
    cards.splice(at < 0 ? cards.length : at, 0, <NewNote key={`${NEW}:${pending.id}`} pending={pending} />);
  }
  return (
    <aside
      ref={ref}
      class="note-margin"
      aria-label="Notes"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) activeNote.value = null;
      }}
    >
      {cards}
    </aside>
  );
}

/** A line from what each note's on to its card: dotted, and stronger for the one picked out. */
export function NoteLines() {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    const draw = (ed: ScriptEditor) => {
      const spread = svg.parentElement;
      const margin = spread?.querySelector<HTMLElement>(".note-margin");
      if (!spread || !margin) return svg.replaceChildren();
      const origin = spread.getBoundingClientRect();
      svg.setAttribute("width", String(spread.scrollWidth));
      svg.setAttribute("height", String(spread.scrollHeight));
      const draft = currentDraft(board.peek());
      const byId = new Map(draft.notes.map((x) => [x.id, x]));
      const now = composer.peek();
      const picked = now?.kind === "note" ? NEW : activeNote.peek();
      const ns = "http://www.w3.org/2000/svg";
      const out: SVGElement[] = [];
      // Where each card is going, not where it is: cards slide to their places.
      const m = margin.getBoundingClientRect();
      for (const card of margin.querySelectorAll<HTMLElement>(":scope > .note-card")) {
        const id = card.dataset.id ?? "";
        const n = id === NEW ? (now?.kind === "note" ? now : null) : byId.get(id);
        const to = n && anchorPoint(ed, n);
        if (!to) continue;
        const x1 = m.left + card.offsetLeft + card.offsetWidth - origin.left;
        const y1 = m.top + (parseFloat(card.style.top) || 0) - origin.top + 17;
        const x2 = to.x - origin.left - 5;
        const y2 = to.y - origin.top;
        const bend = Math.max(12, (x2 - x1) / 2);
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`);
        const dot = document.createElementNS(ns, "circle");
        dot.setAttribute("cx", String(x2));
        dot.setAttribute("cy", String(y2));
        dot.setAttribute("r", "2.5");
        const g = document.createElementNS(ns, "g");
        g.setAttribute("class", id === picked ? "note-line active" : "note-line");
        g.dataset.id = id;
        g.append(path, dot);
        out.push(g);
      }
      svg.replaceChildren(...out);
    };
    if (scriptEditor) draw(scriptEditor);
    return afterLayout(draw);
  }, []);
  return <svg ref={ref} class="note-lines" aria-hidden="true" />;
}

/** The note button's size, in pixels. */
const BUTTON = 22;

/**
 * Beside the element the pointer's over, in the page's left margin: a button
 * to write a note on it. Gone while typing, until the pointer moves again.
 */
export function ElementNoteButton() {
  const [at, setAt] = useState<{ line: number; top: number; left: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const spread = ref.current?.parentElement ?? document.querySelector<HTMLElement>(".script-spread");
    if (!spread) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const ed = scriptEditor;
        const sheet = spread.querySelector<HTMLElement>(".script-sheet");
        if (!ed || !sheet || composer.peek()) return setAt(null);
        const s = sheet.getBoundingClientRect();
        if (e.clientX < s.left || e.clientX > s.right) return setAt(null);
        const text = ed.root.getBoundingClientRect();
        // Halfway across the widest elements, and inside every element's column.
        const x = text.left + text.width * 0.55;
        const el = document.elementsFromPoint(x, e.clientY).find((n) => n.parentElement === ed.root && n.classList.contains("ln")) as HTMLElement | undefined;
        if (!el) return;
        const line = Array.prototype.indexOf.call(ed.root.children, el);
        const o = spread.getBoundingClientRect();
        const top = ed.topOf({ line, offset: 0 }) ?? el.getBoundingClientRect().top;
        const row = parseFloat(getComputedStyle(el).lineHeight) || 16;
        // Level with the element's first line, just left of where the text starts.
        setAt({ line, top: Math.round(top - o.top + row / 2 - BUTTON / 2), left: Math.round(text.left - o.left - BUTTON - 8) });
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      setAt(null);
    };
    const typed = () => setAt(null);
    // The page moved (a margin came or went, it was zoomed, typed in): gone, until the pointer moves again.
    const moved = afterLayout(() => setAt(null));
    spread.addEventListener("pointermove", move);
    spread.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", typed, true);
    return () => {
      cancelAnimationFrame(frame);
      moved();
      spread.removeEventListener("pointermove", move);
      spread.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", typed, true);
    };
  }, []);
  // Not on an empty line: there's nothing there yet for a note to be on.
  const ln = at && !composer.value ? currentDraft().script[at.line] : undefined;
  const type = ln?.text ? ln.type : undefined;
  const name = type ? ELEMENT[type].name.toLowerCase() : "";
  return (
    <button
      ref={ref}
      type="button"
      class="element-note"
      hidden={!at || !type}
      style={at ? { top: `${at.top}px`, left: `${at.left}px` } : undefined}
      title={`A note on this ${name}`}
      aria-label={`A note on this ${name}`}
      onMouseDown={keep}
      onClick={() => {
        if (!at) return;
        setAt(null);
        startNoteOn(at.line);
      }}
    >
      <NoteIcon />
    </button>
  );
}

/** The toolbar's Notes menu: how many there are, and what can be done. */
export function NotesMenu() {
  const d = currentDraft(board.value);
  const count = d.notes.length;
  const shown = showNotes.value;
  return (
    <MarginMenu label="Notes" icon={<NoteIcon />} count={count} countLabel={`${count} note${count === 1 ? "" : "s"}`}>
      {(close) => (
        <>
          <MenuAction label="Note" keys="Ctrl+Alt+N" run={() => startComposing("note")} close={close} />
          <hr />
          <MenuCheck label="Show notes" on={shown} run={() => setShown({ notes: !shown })} close={close} />
        </>
      )}
    </MarginMenu>
  );
}
