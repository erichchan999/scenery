// The Script tab's comments: marked on the text they're on (or on a note),
// and written, answered and resolved on cards in the margin right of the
// page, as in a shared document. A comment can say more than text: some
// script (a change suggested, written as script, to copy into the script),
// a picture, a song. See SCOPE.md, "Comments".

import type { JSX } from "preact";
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
  me,
  scriptSel,
  setCommentStatus,
  setShown,
  showComments,
  showResolved,
  tab,
  type Composer,
} from "../store";
import { byPlace, isDetached, isOpen, personName } from "../drafts";
import { isEmptyBody, bodySummary } from "../blocks";
import { caretAt, isCollapsed, ordered, type Script } from "../script";
import type { ScriptEditor } from "../scriptEditor";
import { scriptEditor } from "../scriptHandle";
import type { Block, Comment, Draft, Reply } from "../model";
import { BodyEditor, BodyView, keep, postKeys } from "./Body";
import { CheckIcon, CommentIcon, MoreIcon, NoteIcon } from "./icons";
import { NEW, afterLayout, backToScript, layOutCards, refreshMargins, setLayout, startComposing } from "./margins";

/** The comments the margin shows, in the order of what they're on. */
export const shownComments = (d: Draft, resolved: boolean): Comment[] => d.comments.filter((c) => resolved || isOpen(c)).sort(byPlace(d));

// ---------- Small parts ----------

const HUES = ["blue", "green", "orange", "purple", "teal", "pink", "red", "yellow"];

/** Someone's initial, in a colour of their own. */
function Avatar({ id, name }: { id: string; name: string }) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (
    <span class="avatar" style={{ "--who": `var(--${HUES[h % HUES.length]})` }} aria-hidden="true">
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

/** "3:04 PM" today, "Dec 20" this year, "Dec 20, 2025" before. */
export function shortWhen(t: Date, now = new Date()): string {
  if (t.toDateString() === now.toDateString()) return t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return t.toLocaleDateString(undefined, t.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

function When({ at }: { at: string }) {
  const t = new Date(at);
  if (!at || Number.isNaN(t.getTime())) return null;
  return (
    <time dateTime={at} title={t.toLocaleString()}>
      {shortWhen(t)}
    </time>
  );
}

/** Who wrote it and when, with what can be done to it. */
function Byline({ by, at, children }: { by: string; at: string; children?: JSX.Element | (JSX.Element | false | null)[] | false | null }) {
  const name = personName(board.value, by);
  return (
    <header class="comment-head">
      <Avatar id={by} name={name} />
      <div class="comment-who">
        <span class="comment-name">{name}</span>
        <When at={at} />
      </div>
      {children}
    </header>
  );
}

/** Close a menu when pressing outside it, or on Esc. */
export function useDismiss(open: boolean, close: () => void, root: { current: HTMLElement | null }) {
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
}

export type MenuItem = readonly [label: string, run: () => void] | null | false;

/** ⋯: what else can be done to a comment, reply or note. */
export function MoreMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);
  const shown = items.filter((i): i is readonly [string, () => void] => !!i);
  return (
    <div class="more" ref={root}>
      <button type="button" class="comment-icon" aria-label={label} title="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreIcon />
      </button>
      {open && (
        <div class="menu more-menu" role="menu">
          {shown.map(([text, run]) => (
            <button
              type="button"
              role="menuitem"
              key={text}
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <span>{text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A comment on a note says which, above what it says. */
function OnNote({ d, note }: { d: Draft; note: string }) {
  const n = d.notes.find((x) => x.id === note);
  if (!n) return null;
  const said = bodySummary(n.body, 48);
  return (
    <p class="comment-on-note">
      <NoteIcon />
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
  const [body, setBody] = useState<Block[]>([]);
  const ready = !isEmptyBody(body);
  const post = () => {
    if (!ready) return;
    addComment(pending.note === null ? { from: pending.from, to: pending.to } : { note: pending.note }, body);
    if (pending.note === null) backToScript(caretAt(pending.to.line, pending.to.offset));
  };
  const cancel = () => {
    composer.value = null;
    if (pending.note === null) backToScript({ anchor: pending.from, focus: pending.to });
  };
  return (
    <article class="comment-card active composing" data-id={NEW} aria-label="New comment" onKeyDownCapture={postKeys(post, cancel)}>
      <Byline by={me()} at="" />
      {pending.note !== null && <OnNote d={d} note={pending.note} />}
      <BodyEditor initial={[]} set={setBody} placeholder="Comment" label="Comment" focus startScript={linesUnder(pending)} />
      <div class="comment-actions">
        <button type="button" class="primary" disabled={!ready} title="Ctrl+Enter" onClick={post}>
          Comment
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </article>
  );
}

/** What a comment says (or a reply), being changed. */
function EditBody({ initial, save, done, label, startScript }: { initial: readonly Block[]; save: (body: Block[]) => void; done: () => void; label: string; startScript?: () => Script | null }) {
  const [body, setBody] = useState<Block[]>(initial.slice());
  const ok = !isEmptyBody(body);
  const run = () => {
    if (!ok) return;
    save(body);
    done();
  };
  return (
    <div class="comment-edit" onKeyDownCapture={postKeys(run, done)}>
      <BodyEditor initial={initial} set={setBody} placeholder={label} label={label} focus startScript={startScript} />
      <div class="comment-actions">
        <button type="button" class="primary" disabled={!ok} onClick={run}>
          Save
        </button>
        <button type="button" onClick={done}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ReplyItem({ c, r }: { c: Comment; r: Reply }) {
  const [editing, setEditing] = useState(false);
  return (
    <li class="comment-reply">
      <Byline by={r.by} at={r.at}>
        <MoreMenu
          label="More for this reply"
          items={[
            ["Edit", () => setEditing(true)],
            ["Delete", () => deleteReply(c.id, r.id)],
          ]}
        />
      </Byline>
      {editing ? <EditBody initial={r.body} save={(body) => editReply(c.id, r.id, body)} done={() => setEditing(false)} label="Reply" /> : <BodyView body={r.body} />}
    </li>
  );
}

/** Under the card picked out: a reply to it. Its buttons for script, a picture or a song show once it's being written. */
function ReplyBox({ id }: { id: string }) {
  const [round, setRound] = useState(0);
  const [body, setBody] = useState<Block[]>([]);
  const [typing, setTyping] = useState(false);
  const post = () => {
    if (isEmptyBody(body)) return;
    addReply(id, body);
    setBody([]);
    setRound(round + 1); // a fresh box
  };
  const cancel = () => {
    setBody([]);
    setRound(round + 1);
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
      <BodyEditor key={round} initial={[]} set={setBody} placeholder="Reply" label="Reply" />
      {writing && (
        <div class="comment-actions">
          <button type="button" class="primary" disabled={isEmptyBody(body)} title="Ctrl+Enter" onMouseDown={keep} onClick={post}>
            Reply
          </button>
          <button type="button" onMouseDown={keep} onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function CommentCard({ c, d, active }: { c: Comment; d: Draft; active: boolean }) {
  const [editing, setEditing] = useState(false);
  const open = isOpen(c);
  const detached = isDetached(c);
  const classes = ["comment-card", active && "active", !open && "resolved"].filter(Boolean).join(" ");
  return (
    <article
      class={classes}
      data-id={c.id}
      aria-label={open ? "Comment" : "Resolved comment"}
      onPointerDown={() => {
        if (activeComment.peek() !== c.id) activeComment.value = c.id;
        if (c.note !== null && activeNote.peek() !== c.note) activeNote.value = c.note;
      }}
    >
      <Byline by={c.by} at={c.at}>
        {!open && (
          <span class="resolved-badge" title="Resolved: Reopen it from ⋯">
            <CheckIcon />
            Resolved
          </span>
        )}
        <MoreMenu
          label="More for this comment"
          items={[
            ["Edit", () => setEditing(true)],
            open ? ["Resolve", () => setCommentStatus(c.id, "resolved")] : ["Reopen", () => setCommentStatus(c.id, "open")],
            ["Delete", () => deleteComment(c.id)],
          ]}
        />
      </Byline>
      {c.note !== null && <OnNote d={d} note={c.note} />}
      {editing ? (
        <EditBody initial={c.body} save={(body) => editComment(c.id, body)} done={() => setEditing(false)} label="Comment" startScript={c.note === null ? () => d.script.slice(c.from.line, c.to.line + 1) : undefined} />
      ) : (
        <BodyView body={c.body} />
      )}
      {detached && <p class="comment-gone">{c.quote ? `The text it was on is gone: “${c.quote.length > 80 ? `${c.quote.slice(0, 79)}…` : c.quote}”` : "The text it was on is gone."}</p>}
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

/** How far down the window what a comment's on is: its text, or its note's card. */
function topOfComment(ed: ScriptEditor, c: { from: { line: number; offset: number }; note: string | null }): number | null {
  if (c.note === null) return ed.topOf(c.from);
  const card = document.querySelector<HTMLElement>(`.note-margin .note-card[data-id="${CSS.escape(c.note)}"]`);
  // Where the note's card is going (cards slide to their places), not where it is.
  return card?.parentElement ? card.parentElement.getBoundingClientRect().top + (parseFloat(card.style.top) || 0) : ed.topOf(c.from);
}

/** The margin right of the page: a card for each comment, level with what it's on. */
export function CommentMargin() {
  const d = currentDraft(board.value);
  const comments = shownComments(d, showResolved.value);
  const active = activeComment.value;
  const pending = composer.value?.kind === "comment" ? composer.value : null;
  const ref = useRef<HTMLElement>(null);
  const watch = useRef<ResizeObserver | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    setLayout("comments", (ed) => {
      const draft = currentDraft(board.peek());
      const byId = new Map(draft.comments.map((c) => [c.id, c]));
      const now = composer.peek();
      const placed = Array.from(el.querySelectorAll<HTMLElement>(":scope > .comment-card"), (card) => {
        const id = card.dataset.id ?? "";
        const c = id === NEW ? (now?.kind === "comment" ? now : null) : byId.get(id);
        return { card, id, y: c ? topOfComment(ed, c) : null };
      });
      layOutCards(el, placed, now?.kind === "comment" ? NEW : activeComment.peek());
    });
    // A card growing or shrinking (a reply being typed, a picture drawn) moves the ones below it.
    watch.current = new ResizeObserver(() => refreshMargins());
    return () => {
      watch.current?.disconnect();
      setLayout("comments", null);
    };
  }, []);

  // After every change: anything could have moved.
  useLayoutEffect(() => {
    const ro = watch.current!;
    ro.disconnect();
    for (const card of ref.current!.children) ro.observe(card);
    refreshMargins();
  });

  // The new card goes among the others in the order of what it's on.
  const cards: JSX.Element[] = comments.map((c) => <CommentCard key={c.id} c={c} d={d} active={c.id === active} />);
  if (pending) {
    const sorted = byPlace(d);
    const stand: Comment = { id: NEW, by: "", at: "\uffff", changed: "", note: pending.note, from: pending.from, to: pending.to, quote: "", body: [], status: "open", replies: [] };
    const at = comments.findIndex((c) => sorted(c, stand) > 0);
    cards.splice(at < 0 ? cards.length : at, 0, <NewCard key={`${NEW}:${pending.id}`} pending={pending} />);
  }
  return (
    <aside
      ref={ref}
      class="comment-margin"
      aria-label="Comments"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) activeComment.value = null;
      }}
    >
      {cards}
    </aside>
  );
}

/** Comment and Note, beside what's selected in the script. */
export function SelectionActions() {
  const sel = scriptSel.value;
  const showing = !composer.value && tab.value === "script" && !!sel && !isCollapsed(sel);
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
      el.style.top = `${Math.max(0, Math.round(y - spread.getBoundingClientRect().top - 4))}px`;
      el.style.left = `${sheet.offsetLeft + sheet.offsetWidth - el.offsetWidth - 8}px`;
    };
    if (scriptEditor) place(scriptEditor);
    return afterLayout(place);
  });
  if (!showing) return null;
  return (
    <div ref={ref} class="selection-actions" role="toolbar" aria-label="The selection">
      <button type="button" title="Comment (Ctrl+Alt+M)" aria-label="Comment" onMouseDown={keep} onClick={() => startComposing("comment")}>
        <CommentIcon />
      </button>
      <button type="button" title="Note (Ctrl+Alt+N)" aria-label="Note" onMouseDown={keep} onClick={() => startComposing("note")}>
        <NoteIcon />
      </button>
    </div>
  );
}

/** A menu in the Script tab's toolbar: Comments, Notes. */
export function MarginMenu({
  label,
  icon,
  count,
  countLabel,
  children,
}: {
  label: string;
  icon: JSX.Element;
  count: number;
  countLabel: string;
  children: (close: () => void) => JSX.Element;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);
  return (
    <div class="margin-menu" ref={root}>
      <button
        type="button"
        class="margin-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={count ? `${label}: ${countLabel}` : label}
        title={count ? countLabel : label}
        onMouseDown={keep}
        onClick={() => setOpen(!open)}
      >
        {icon}
        <span class="long">{label}</span>
        {count > 0 && <span class="count">{count}</span>}
      </button>
      {open && (
        <div class="menu" role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/** A menu item, with its keys. */
export function MenuAction({ label, keys, run, close, disabled = false }: { label: string; keys: string; run: () => unknown; close: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onMouseDown={keep}
      onClick={() => {
        close();
        void run();
      }}
    >
      <span>{label}</span>
      <kbd>{keys}</kbd>
    </button>
  );
}

/** A menu item that's on or off. */
export function MenuCheck({ label, on, run, close, disabled = false }: { label: string; on: boolean; run: () => void; close: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      disabled={disabled}
      onMouseDown={keep}
      onClick={() => {
        close();
        run();
      }}
    >
      <span>
        <span class="check" aria-hidden="true">
          {on ? "✓" : ""}
        </span>
        {label}
      </span>
    </button>
  );
}

/** The toolbar's Comments menu: how many are open, and what can be done. */
export function CommentsMenu() {
  const d = currentDraft(board.value);
  const count = d.comments.filter(isOpen).length;
  const shown = showComments.value;
  const resolved = showResolved.value;
  return (
    <MarginMenu label="Comments" icon={<CommentIcon />} count={count} countLabel={`${count} open`}>
      {(close) => (
        <>
          <MenuAction label="Comment" keys="Ctrl+Alt+M" run={() => startComposing("comment")} close={close} />
          <hr />
          <MenuCheck label="Show comments" on={shown} run={() => setShown({ comments: !shown })} close={close} />
          <MenuCheck label="Show resolved" on={resolved} run={() => setShown({ resolved: !resolved })} close={close} disabled={!shown} />
        </>
      )}
    </MarginMenu>
  );
}
