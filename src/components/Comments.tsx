// The Script tab's comments: marked on the text they're on (or on a note),
// and written, answered and resolved on cards in the margin right of the
// page (around the notes there), as in a shared document. A comment can
// say more than text: some script (a change suggested, written as script,
// to copy into the script), a picture, a song. See SCOPE.md, "Comments".

import { batch } from "@preact/signals";
import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  activeComment,
  activeNote,
  addComment,
  addReply,
  board,
  composer,
  currentDraft,
  deleteComment,
  deleteReply,
  editComment,
  editReply,
  halfWritten,
  isLocked,
  me,
  newKey,
  scriptSel,
  setCommentStatus,
  setShown,
  showComments,
  showResolved,
  tab,
  type Composer,
} from "../store";
import { byPlace, isOpen, personName, placeOf } from "../drafts";
import { isOnNothing } from "../anchors";
import { isEmptyBody, bodySummary } from "../blocks";
import { caretAt, isCollapsed, ordered, type Pos, type Script } from "../script";
import type { ScriptEditor } from "../scriptEditor";
import { backToScript, scriptEditor } from "../scriptHandle";
import type { Block, Comment, Draft, Reply } from "../model";
import { keep } from "../dom";
import { BodyEditor, BodyView, OnNothing, PostOrCancel, WriteBody, postKeys } from "./Body";
import { CheckIcon, CommentIcon, CommentsIcon, DeleteIcon, NoteIcon, RenameIcon, ReopenIcon, ResolveIcon } from "./icons";
import { MarginMenu, MenuAction, MenuCheck, MoreMenu } from "./Menu";
import { When } from "./When";
import { NEW, afterLayout, backToCard, bringInSight, startComposing } from "./margins";

/** The comments the margin shows, in the order of what they're on. */
const shownComments = (d: Draft, resolved: boolean): Comment[] => d.comments.filter((c) => resolved || isOpen(c)).sort(byPlace(d));

// ---------- Small parts ----------

const HUES = ["blue", "green", "orange", "purple", "teal", "pink", "red", "yellow"];

/** Someone's initial, in a colour of their own. */
function Avatar({ id }: { id: string }) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (
    <span class="avatar" style={{ "--who": `var(--${HUES[h % HUES.length]})` }} aria-hidden="true">
      {personName(board.value, id).charAt(0).toUpperCase()}
    </span>
  );
}

/** Who wrote it and when, with what can be done to it. */
function Byline({ by, at, children }: { by: string; at: string; children?: ComponentChildren }) {
  return (
    <header class="comment-head">
      <Avatar id={by} />
      <div class="comment-who">
        <span class="comment-name">{personName(board.value, by)}</span>
        <When at={at} />
      </div>
      {children}
    </header>
  );
}

/** A comment on a note says which, above what it says. */
function OnNote({ d, note }: { d: Draft; note: string }) {
  const n = d.notes.find((x) => x.id === note);
  if (!n) return null;
  const said = bodySummary(n.body, 48);
  return (
    <p class="comment-on-note">
      <NoteIcon size={13} />
      <span>On a note{said ? `: ${said}` : ""}</span>
    </p>
  );
}

// ---------- Cards ----------

/** The whole lines a comment's on, for some script put in it to start from: the lines as they are, to change as you'd have them. */
const linesUnder = (pending: Composer) => (): Script | null => (pending.note === null ? currentDraft().script.slice(pending.from.line, pending.to.line + 1) : null);

/** A new comment being written. */
function NewCard({ pending }: { pending: Composer }) {
  const d = currentDraft(board.value);
  const post = (body: Block[]) => {
    addComment(pending.note === null ? { from: pending.from, to: pending.to } : { note: pending.note }, body);
    if (pending.note === null) backToScript(caretAt(pending.to.line, pending.to.offset));
    else backToCard(pending.note);
  };
  const cancel = () => {
    composer.value = null;
    if (pending.note === null) backToScript({ anchor: pending.from, focus: pending.to });
    else backToCard(pending.note);
  };
  return (
    <article class="comment-card active writing" data-id={NEW} aria-label="New comment">
      <Byline by={me()} at="" />
      {pending.note !== null && <OnNote d={d} note={pending.note} />}
      <WriteBody what={newKey(pending)} label="Comment" action="Comment" post={post} cancel={cancel} startScript={linesUnder(pending)} />
    </article>
  );
}

function ReplyItem({ c, r }: { c: Comment; r: Reply }) {
  const [editing, setEditing] = useState<boolean | null>(halfWritten.has(r.id) || null); // null: it hasn't been yet
  return (
    <li class="comment-reply">
      <Byline by={r.by} at={r.at}>
        {!editing && (
          <MoreMenu label="More for this reply" back={editing === false}>
            <MenuAction label="Edit" icon={<RenameIcon />} run={() => setEditing(true)} />
            <MenuAction label="Delete" icon={<DeleteIcon />} run={() => deleteReply(c.id, r.id)} danger />
          </MoreMenu>
        )}
      </Byline>
      {editing ? (
        <WriteBody
          what={r.id}
          initial={r.body}
          label="Reply"
          action="Save"
          post={(body) => {
            editReply(c.id, r.id, body);
            setEditing(false);
          }}
          cancel={() => setEditing(false)}
        />
      ) : (
        <BodyView body={r.body} />
      )}
    </li>
  );
}

/** Under the card picked out: a reply to it. One line to begin with; what's along its foot shows once it's being written. Half written, it's there again when the card's picked out again. */
function ReplyBox({ id }: { id: string }) {
  const what = `to ${id}`;
  const [round, setRound] = useState(0);
  const [body, setBody] = useState(halfWritten.get(what) ?? []);
  const [typing, setTyping] = useState(false);
  const write = (b: Block[]) => {
    halfWritten.set(what, b);
    setBody(b);
  };
  const startAfresh = () => {
    write([]);
    setRound(round + 1);
  };
  const post = () => {
    if (isEmptyBody(body)) return;
    addReply(id, body);
    startAfresh();
  };
  const cancel = () => {
    startAfresh();
    setTyping(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const writing = typing || !isEmptyBody(body);
  return (
    <div
      class={`reply-box${writing ? " writing" : ""}`}
      onKeyDownCapture={postKeys(post, cancel)}
      onFocusCapture={() => setTyping(true)}
      onBlurCapture={(e) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setTyping(false);
      }}
    >
      <Avatar id={me()} />
      <BodyEditor key={round} initial={body} set={write} placeholder="Reply" label="Reply">
        <PostOrCancel action="Reply" ready={!isEmptyBody(body)} post={post} cancel={cancel} />
      </BodyEditor>
    </div>
  );
}

function CommentCard({ c, d, active }: { c: Comment; d: Draft; active: boolean }) {
  const [editing, setEditing] = useState<boolean | null>(halfWritten.has(c.id) || null); // null: it hasn't been yet
  const open = isOpen(c);
  /** Picked out: with the note it's on, if it's on one. */
  const pick = (e: MouseEvent) => {
    if (!active) bringInSight(e.currentTarget as HTMLElement);
    batch(() => {
      activeComment.value = c.id;
      activeNote.value = c.note;
    });
  };
  const classes = ["comment-card", active && "active", !open && "resolved", editing && "writing"].filter(Boolean).join(" ");
  return (
    <article class={classes} data-id={c.id} aria-label={open ? "Comment" : "Resolved comment"} onClickCapture={pick}>
      <Byline by={c.by} at={c.at}>
        {!open && (
          <span class="resolved-badge" title="Resolved: Reopen it from ⋯">
            <CheckIcon size={12} />
            Resolved
          </span>
        )}
        {!editing && (
          <MoreMenu label="More for this comment" back={editing === false}>
            <MenuAction label="Edit" icon={<RenameIcon />} run={() => setEditing(true)} />
            {open ? (
              <MenuAction label="Resolve" icon={<ResolveIcon />} run={() => setCommentStatus(c.id, "resolved")} />
            ) : (
              <MenuAction label="Reopen" icon={<ReopenIcon />} run={() => setCommentStatus(c.id, "open")} />
            )}
            <MenuAction label="Delete" icon={<DeleteIcon />} run={() => deleteComment(c.id)} danger />
          </MoreMenu>
        )}
      </Byline>
      {c.note !== null && <OnNote d={d} note={c.note} />}
      {editing ? (
        <WriteBody
          what={c.id}
          initial={c.body}
          label="Comment"
          action="Save"
          post={(body) => {
            editComment(c.id, body);
            setEditing(false);
          }}
          cancel={() => setEditing(false)}
          startScript={c.note === null ? () => d.script.slice(c.from.line, c.to.line + 1) : undefined}
        />
      ) : (
        <BodyView body={c.body} />
      )}
      {isOnNothing(c) && <OnNothing what="The text it was on" quote={c.quote} />}
      {c.replies.length > 0 && (
        <ol class="comment-replies">
          {c.replies.map((r) => (
            <ReplyItem key={r.id} c={c} r={r} />
          ))}
        </ol>
      )}
      {active && open && !editing && <ReplyBox id={c.id} />}
    </article>
  );
}

/** The comments' cards for the margin, each with where what it's on starts (a comment on a note: where the note's on), a new one being written among them. */
export function commentCards(d: Draft, resolved: boolean, active: string | null, pending: Composer | null): { at: Pos; card: JSX.Element }[] {
  const out = shownComments(d, resolved).map((c) => ({ at: placeOf(d, c), card: <CommentCard key={c.id} c={c} d={d} active={c.id === active} /> }));
  if (pending?.kind === "comment") out.push({ at: placeOf(d, pending), card: <NewCard key={`${NEW}:${pending.id}`} pending={pending} /> });
  return out;
}

/** Comment and Note, beside what's selected in the script. */
export function SelectionActions() {
  const sel = scriptSel.value;
  const showing = !composer.value && tab.value === "script" && !!sel && !isCollapsed(sel);
  const locked = isLocked(board.value);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = (ed: ScriptEditor) => {
      const now = scriptSel.peek();
      const spread = el.parentElement;
      const sheet = spread?.querySelector<HTMLElement>(".script-sheet");
      const y = now && ed.topOf(ordered(now)[0]);
      if (!spread || !sheet || y == null) return;
      el.style.top = `${Math.max(0, Math.round(y - spread.getBoundingClientRect().top - 10))}px`;
      el.style.left = `${sheet.offsetLeft + sheet.offsetWidth - el.offsetWidth - 8}px`;
    };
    if (scriptEditor) place(scriptEditor);
    return afterLayout(place);
  });
  if (!showing) return null;
  return (
    <div ref={ref} class="selection-actions" role="toolbar" aria-label="The selection" aria-orientation="vertical">
      {/* A locked draft takes no more notes: only comments. */}
      {!locked && (
        <button type="button" class="icon-btn small" title="Note (Ctrl+Alt+N)" aria-label="Note" onMouseDown={keep} onClick={() => startComposing("note")}>
          <NoteIcon />
        </button>
      )}
      <button type="button" class="icon-btn small" title="Comment (Ctrl+Alt+M)" aria-label="Comment" onMouseDown={keep} onClick={() => startComposing("comment")}>
        <CommentIcon />
      </button>
    </div>
  );
}

/** The toolbar's Comments menu: how many are open, and what can be done. */
export function CommentsMenu() {
  const d = currentDraft(board.value);
  const count = d.comments.filter(isOpen).length;
  const shown = showComments.value;
  const resolved = showResolved.value;
  return (
    <MarginMenu label="Comments" icon={<CommentsIcon class="for-comments" />} count={count} countLabel={`${count} open`}>
      <MenuAction label="Comment" icon={<CommentIcon />} keys="Ctrl+Alt+M" run={() => startComposing("comment")} />
      <hr />
      <MenuCheck label="Show comments" on={shown} run={() => setShown({ comments: !shown })} />
      <MenuCheck label="Show resolved" on={resolved} run={() => setShown({ resolved: !resolved })} disabled={!shown} />
    </MarginMenu>
  );
}
