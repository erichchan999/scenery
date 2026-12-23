// The Script tab's notes: the writer's own, in the margin right of the page
// (where they come before the comments), each with a dotted line from what
// it's on (some of the text, or a whole element) to its card. A note can say
// anything a comment can (text with some script, pictures, a song on
// Spotify in it), and can be commented on. See SCOPE.md, "Notes".

import { batch } from "@preact/signals";
import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { activeComment, activeNote, addNote, board, composer, currentDraft, deleteNote, editNote, halfWritten, isLocked, newKey, setShown, showComments, showNotes, type Composer } from "../store";
import { isOpen, notesByPlace } from "../drafts";
import { isOnNothing } from "../anchors";
import { caretAt, type Pos } from "../script";
import type { ScriptEditor } from "../scriptEditor";
import { scriptEditor } from "../scriptHandle";
import type { Block, Draft, Note } from "../model";
import { keep } from "../dom";
import { BodyView, OnNothing, WriteBody } from "./Body";
import { ask } from "../dialogs";
import { CommentIcon, CommentsIcon, DeleteIcon, NoteIcon, RenameIcon } from "./icons";
import { MarginMenu, MenuAction, MenuCheck, MoreMenu } from "./Menu";
import { NEW, afterLayout, backFrom, bringInSight, pointedCard, startCommentOn, startComposing } from "./margins";
import { count } from "../words";

/** A note's card's head: the mark of a note, where a comment has who wrote it (and what can be done to it, in the corner). */
function NoteHead({ children }: { children?: ComponentChildren }) {
  return (
    <header class="note-head">
      <NoteIcon />
      {children && <div class="note-tools">{children}</div>}
    </header>
  );
}

/** A new note being written. */
function NewNote({ pending }: { pending: Composer }) {
  const post = (body: Block[]) => {
    addNote(pending.from, pending.to, pending.element, body);
    backFrom(pending, caretAt(pending.to.line, pending.to.offset));
  };
  const cancel = () => {
    composer.value = null;
    backFrom(pending, pending.element ? caretAt(pending.from.line, 0) : { anchor: pending.from, focus: pending.to });
  };
  return (
    <article class="note-card active writing" data-id={NEW} aria-label="New note">
      <NoteHead />
      <WriteBody what={newKey(pending)} label="Note" action="Add note" post={post} cancel={cancel} />
    </article>
  );
}

function NoteCard({ n, d, active }: { n: Note; d: Draft; active: boolean }) {
  const locked = !!d.locked;
  const [editing, setEditing] = useState<boolean | null>(halfWritten.has(n.id) || null); // null: it hasn't been yet
  const writing = editing && !locked;
  const comments = d.comments.filter((c) => c.note === n.id);
  const open = comments.filter(isOpen).length;
  /** Picked out: with a comment on it, if one of them is already. */
  const pick = (e: MouseEvent) => {
    if (!active) bringInSight(e.currentTarget as HTMLElement);
    batch(() => {
      activeNote.value = n.id;
      if (!comments.some((c) => c.id === activeComment.peek())) activeComment.value = null;
    });
  };
  const remove = async () => {
    const k = comments.length;
    const detail = `${k === 1 ? "The comment on it goes" : `The ${k} comments on it go`} too. Ctrl+Z puts them back.`;
    if (!k || (await ask({ title: "Delete this note?", detail, action: "Delete note" }))) deleteNote(n.id);
  };
  const classes = ["note-card", active && "active", writing && "writing"].filter(Boolean).join(" ");
  return (
    <article class={classes} data-id={n.id} aria-label="Note" onClickCapture={pick}>
      <NoteHead>
        {!writing && comments.length > 0 && (
          <button
            type="button"
            class="note-comments"
            title={open ? `${count(open, "open comment")} on it` : "Comments on it"}
            aria-label={`Comments on this note: ${comments.length}`}
            onMouseDown={keep}
            onClick={() => {
              if (!showComments.peek()) setShown({ comments: true });
              activeComment.value = (comments.find(isOpen) ?? comments[0]).id;
            }}
          >
            <CommentsIcon size={14} />
            {comments.length}
          </button>
        )}
        {/* A locked draft's notes stay as they are: they can only be commented on. */}
        {!writing && (
          <MoreMenu label="More for this note" back={editing === false}>
            {!locked && <MenuAction label="Edit" icon={<RenameIcon />} run={() => setEditing(true)} />}
            <MenuAction label="Comment" icon={<CommentIcon />} run={() => startCommentOn(n.id)} />
            {!locked && <MenuAction label="Delete" icon={<DeleteIcon />} run={remove} danger />}
          </MoreMenu>
        )}
      </NoteHead>
      {writing ? (
        <WriteBody
          what={n.id}
          initial={n.body}
          label="Note"
          action="Save"
          post={(body) => {
            editNote(n.id, body);
            setEditing(false);
          }}
          cancel={() => setEditing(false)}
        />
      ) : (
        <BodyView body={n.body} />
      )}
      {isOnNothing(n) && <OnNothing what="What it was on" quote={n.quote} />}
    </article>
  );
}

/**
 * Where a note's line starts, in window coordinates: just right of the
 * text, level with the middle of the first line of what it's on (which is
 * marked). Null if it's on nothing, or that isn't drawn.
 */
function anchorPoint(ed: ScriptEditor, n: { from: Pos; to: Pos; element: boolean }): { x: number; y: number } | null {
  if (isOnNothing(n)) return null;
  const r = ed.rangeOf(n.from, n.element ? n.from : n.to);
  const rect = r && Array.from(r.getClientRects()).find((x) => x.height > 0);
  const line = ed.root.children[n.from.line] as HTMLElement | undefined;
  const box = line?.getBoundingClientRect();
  const right = ed.root.getBoundingClientRect().right;
  if (!rect && !box) return null;
  const h = rect?.height || parseFloat(getComputedStyle(ed.root).lineHeight) || 16;
  return { x: right, y: (rect?.top ?? box!.top) + h / 2 };
}

function svgElement(name: "g" | "path" | "circle", attributes: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
  return el;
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

/** A line from what each note's on to its card: dotted, a dot at either end, and stronger for the one picked out or pointed at. */
export function NoteLines() {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    const draw = (ed: ScriptEditor) => {
      const spread = svg.parentElement;
      const margin = spread?.querySelector<HTMLElement>(".side-margin");
      if (!spread || !margin || !showNotes.peek()) return svg.replaceChildren();
      const origin = spread.getBoundingClientRect();
      const draft = currentDraft(board.peek());
      const byId = new Map(draft.notes.map((x) => [x.id, x]));
      const now = composer.peek();
      const picked = now?.kind === "note" ? NEW : activeNote.peek();
      const pointed = pointedCard();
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
        const g = svgElement("g", { class: ["note-line", id === picked && "active", id === pointed && "pointed"].filter(Boolean).join(" ") });
        g.append(
          svgElement("path", { d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}` }),
          svgElement("circle", { cx: x1, cy: y1, r: 2.5 }),
          svgElement("circle", { cx: x2, cy: y2, r: 3 }),
        );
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
  const n = d.notes.length;
  const shown = showNotes.value;
  const locked = isLocked(board.value);
  return (
    <MarginMenu label="Notes" icon={<NoteIcon class="for-notes" />} count={n} countLabel={count(n, "note")}>
      <MenuAction label="Note" icon={<NoteIcon />} keys="Ctrl+Alt+N" run={() => startComposing("note")} disabled={locked} />
      <hr />
      <MenuCheck label="Show notes" on={shown} run={() => setShown({ notes: !shown })} />
    </MarginMenu>
  );
}
