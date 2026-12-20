// The Script tab's notes: the writer's own, in the margin right of the page
// (where they come before the comments), each with a dotted line from what
// it's on (some of the text, or a whole element) to its card. A note can say
// anything a comment can (text with some script, pictures, a song on
// Spotify in it), and can be commented on. See SCOPE.md, "Notes".

import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { activeComment, activeNote, addNote, board, composer, currentDraft, deleteNote, editNote, isLocked, setShown, showComments, showNotes, type Composer } from "../store";
import { isDetached, isOpen, notesByPlace } from "../drafts";
import { isEmptyBody } from "../blocks";
import { caretAt, type Pos } from "../script";
import type { ScriptEditor } from "../scriptEditor";
import { scriptEditor } from "../scriptHandle";
import type { Block, Draft, Note } from "../model";
import { BodyEditor, BodyView, postKeys } from "./Body";
import { CommentIcon, NoteIcon } from "./icons";
import { MarginMenu, MenuAction, MenuCheck, MoreMenu } from "./Comments";
import { NEW, afterLayout, backToScript, startCommentOn, startComposing } from "./margins";

/** A note's card's head: the mark of a note (and what can be done to it). */
function NoteHead({ children }: { children?: JSX.Element | (JSX.Element | false | null)[] | false | null }) {
  return (
    <header class="note-head">
      <NoteIcon />
      <span class="note-gap" />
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
      <NoteHead />
      <BodyEditor initial={[]} set={setBody} placeholder="Note" label="Note" focus />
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

function NoteCard({ n, d, active }: { n: Note; d: Draft; active: boolean }) {
  const locked = !!d.locked;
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
      <NoteHead>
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
            // A locked draft's notes stay as they are: they can only be commented on.
            !locked && [
              "Edit",
              () => {
                setBody(n.body.slice());
                setEditing(true);
              },
            ],
            ["Comment", () => startCommentOn(n.id)],
            !locked && ["Delete", remove],
          ]}
        />
      </NoteHead>
      {editing && !locked ? (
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

/**
 * Where a note's line starts, in window coordinates: just right of the
 * text, level with the middle of the first line of what it's on (which is
 * marked). Null if it's on nothing, or that isn't drawn.
 */
function anchorPoint(ed: ScriptEditor, n: { from: Pos; to: Pos; element: boolean }): { x: number; y: number } | null {
  if (isDetached(n)) return null;
  const r = ed.rangeOf(n.from, n.element ? n.from : n.to);
  const rect = r && Array.from(r.getClientRects()).find((x) => x.height > 0);
  const line = ed.root.children[n.from.line] as HTMLElement | undefined;
  const box = line?.getBoundingClientRect();
  const right = ed.root.getBoundingClientRect().right;
  if (!rect && !box) return null;
  const h = rect?.height || parseFloat(getComputedStyle(ed.root).lineHeight) || 16;
  return { x: right, y: (rect?.top ?? box!.top) + h / 2 };
}

/** The notes' cards for the margin, each with where what it's on starts (a new one being written among them). */
export function noteCards(d: Draft, active: string | null, pending: Composer | null): { at: Pos; card: JSX.Element }[] {
  const out = d.notes
    .slice()
    .sort(notesByPlace)
    .map((n) => ({ at: n.from, card: <NoteCard key={n.id} n={n} d={d} active={n.id === active} /> }));
  if (pending?.kind === "note") out.push({ at: pending.from, card: <NewNote key={`${NEW}:${pending.id}`} pending={pending} /> });
  return out;
}

/** A line from what each note's on to its card: dotted, and stronger for the one picked out. */
export function NoteLines() {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    const draw = (ed: ScriptEditor) => {
      const spread = svg.parentElement;
      const margin = spread?.querySelector<HTMLElement>(".side-margin");
      if (!spread || !margin || !showNotes.peek()) return svg.replaceChildren();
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
        const from = n && anchorPoint(ed, n);
        if (!from) continue;
        const x1 = from.x - origin.left + 6;
        const y1 = from.y - origin.top;
        const x2 = m.left + card.offsetLeft - origin.left;
        const y2 = m.top + (parseFloat(card.style.top) || 0) - origin.top + 17;
        const bend = Math.max(12, (x2 - x1) / 2);
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`);
        const dot = document.createElementNS(ns, "circle");
        dot.setAttribute("cx", String(x1));
        dot.setAttribute("cy", String(y1));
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

/** The toolbar's Notes menu: how many there are, and what can be done. */
export function NotesMenu() {
  const d = currentDraft(board.value);
  const count = d.notes.length;
  const shown = showNotes.value;
  const locked = isLocked(board.value);
  return (
    <MarginMenu label="Notes" icon={<NoteIcon />} count={count} countLabel={`${count} note${count === 1 ? "" : "s"}`}>
      {(close) => (
        <>
          <MenuAction label="Note" keys="Ctrl+Alt+N" run={() => startComposing("note")} close={close} disabled={locked} />
          <hr />
          <MenuCheck label="Show notes" on={shown} run={() => setShown({ notes: !shown })} close={close} />
        </>
      )}
    </MarginMenu>
  );
}
