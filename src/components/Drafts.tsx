// The Script tab's drafts: which one is being worked on, a step back or on
// to the next, and making, renaming and deleting them. See SCOPE.md, "Drafts".

import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, currentDraft, deleteDraft, draftId, newDraft, renameDraft, showDraft, stepDraft, toggleLock } from "../store";
import { draftIndex } from "../drafts";
import { compareOpen, renameDraftOpen } from "../dialogs";
import { importDraft } from "../importDraftFile";
import { Modal } from "./Modal";
import { shortWhen } from "./Comments";

const keep = (e: MouseEvent) => e.preventDefault();

/** When a draft was made, if it's known: "Dec 20". */
function made(iso: string) {
  const t = new Date(iso);
  return iso && !Number.isNaN(t.getTime()) ? shortWhen(t) : "";
}

/** Delete the draft being worked on, if that's what's meant; the last one can't go. */
export function deleteCurrentDraft() {
  const d = currentDraft();
  if (board.value.drafts.length <= 1) return;
  const count = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
  const has = [d.notes.length && count(d.notes.length, "note"), d.comments.length && count(d.comments.length, "comment")].filter(Boolean);
  const its = has.length ? ` and its ${has.join(" and ")}` : "";
  if (confirm(`Delete “${d.name}”${its}? This can't be undone.`)) deleteDraft(d.id);
}

/** Compare the draft being worked on with the one before it (the first, with the one after it). */
function compareDrafts(drafts: readonly { id: string }[], i: number) {
  compareOpen.value = i > 0 ? { older: drafts[i - 1].id, newer: drafts[i].id } : { older: drafts[0].id, newer: drafts[1].id };
}

/** ‹ Draft 2 ▾ ›: the draft being worked on, the ones either side, and a menu of them all. */
export function DraftSwitcher() {
  const b = board.value;
  const d = currentDraft(b);
  void draftId.value;
  const i = draftIndex(b, d.id);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  const run = (fn: () => unknown) => () => {
    setOpen(false);
    void fn();
  };
  const last = b.drafts.length - 1;
  return (
    <div class="draft-switcher" ref={root}>
      <button type="button" class="draft-step" aria-label="Previous draft" title={i > 0 ? `Back to ${b.drafts[i - 1].name}` : "This is the first draft"} disabled={i <= 0} onMouseDown={keep} onClick={() => stepDraft(-1)}>
        ‹
      </button>
      <button type="button" class="draft-name" aria-haspopup="menu" aria-expanded={open} title="Drafts" onMouseDown={keep} onClick={() => setOpen(!open)}>
        {d.locked && <LockIcon />}
        <span class="draft-label">{d.name}</span>
        <span class="draft-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      <button type="button" class="draft-step" aria-label="Next draft" title={i < last ? `On to ${b.drafts[i + 1].name}` : "This is the newest draft"} disabled={i >= last} onMouseDown={keep} onClick={() => stepDraft(1)}>
        ›
      </button>
      {open && (
        <div class="menu draft-menu" role="menu">
          <div class="menu-heading" aria-hidden="true">
            Drafts
          </div>
          {b.drafts.map((x) => (
            <button type="button" role="menuitemradio" aria-checked={x.id === d.id} key={x.id} onMouseDown={keep} onClick={run(() => showDraft(x.id))}>
              <span>
                <span class="check" aria-hidden="true">
                  {x.id === d.id ? "✓" : ""}
                </span>
                {x.name}
                {x.locked && <LockIcon />}
              </span>
              <kbd>{made(x.made)}</kbd>
            </button>
          ))}
          <hr />
          <button type="button" role="menuitem" onMouseDown={keep} onClick={run(newDraft)} title={`A copy of ${d.name}, with its notes and open comments`}>
            <span>New draft</span>
          </button>
          <button type="button" role="menuitem" onClick={run(importDraft)} title="Drafts from another copy of this project: one that's the same as a draft here brings only its new notes and comments">
            <span>Import draft…</span>
          </button>
          <button type="button" role="menuitem" onClick={run(() => (renameDraftOpen.value = true))}>
            <span>Rename draft…</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={b.drafts.length <= 1}
            title="Two drafts side by side, scene by scene"
            onClick={run(() => compareDrafts(b.drafts, i))}
          >
            <span>Compare drafts…</span>
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={!!d.locked}
            title={d.locked ? "Let its script, title page and notes be changed again" : "Keep its script, title page and notes as they are: it can still be commented on"}
            onMouseDown={keep}
            onClick={run(toggleLock)}
          >
            <span>
              <span class="check" aria-hidden="true">
                {d.locked ? "✓" : ""}
              </span>
              Lock draft
            </span>
          </button>
          <button type="button" role="menuitem" disabled={b.drafts.length <= 1} onClick={run(deleteCurrentDraft)}>
            <span>Delete draft…</span>
          </button>
        </div>
      )}
    </div>
  );
}

/** A padlock: the draft is locked. */
export function LockIcon() {
  return (
    <svg class="lock-icon" viewBox="0 0 16 16" width="13" height="13" aria-label="Locked" role="img">
      <title>Locked: only comments can be added</title>
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6" />
    </svg>
  );
}

const closeRename = () => (renameDraftOpen.value = false);

/** The drafts menu → Rename draft: a new name for the draft being worked on. */
export function RenameDraftDialog() {
  const d = currentDraft();
  const [name, setName] = useState(d.name);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const save = () => {
    renameDraft(d.id, name);
    closeRename();
  };
  return (
    <Modal title="Rename draft" onClose={closeRename}>
      <form
        class="title-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label>
          <span>Name</span>
          <input ref={input} value={name} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <div class="modal-actions">
          <button type="button" onClick={closeRename}>
            Cancel
          </button>
          <button type="submit" class="primary" disabled={!name.trim()}>
            Rename
          </button>
        </div>
      </form>
    </Modal>
  );
}
