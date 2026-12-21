// The Script tab's drafts: which one is being worked on, a step back or on
// to the next; making, importing, comparing, renaming and deleting them;
// and what's done with the one being worked on (printing it, exporting it,
// its title page). See SCOPE.md, "Drafts".

import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, currentDraft, deleteDraft, draftId, newDraft, renameDraft, showDraft, stepDraft, toggleLock } from "../store";
import { draftIndex } from "../drafts";
import { compareOpen, renameDraftOpen, titlePageOpen } from "../dialogs";
import { importAny } from "../importScriptFile";
import { printScript } from "../print";
import { openExport } from "../exportScriptFile";
import { keep } from "../dom";
import { Modal } from "./Modal";
import { Menu, MenuAction, MenuCheck, MenuHeading } from "./Menu";
import { LockIcon } from "./icons";
import { shortWhen } from "./When";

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

/**
 * ‹ Draft 2 ▾ ›: the draft being worked on, the ones either side, and a menu
 * of them all; then what makes drafts (New, Import), what's sent out of
 * this one (Print, Export), and the rest (Compare, Title page, Rename,
 * Lock, Delete).
 */
export function DraftSwitcher() {
  const b = board.value;
  const d = currentDraft(b);
  void draftId.value;
  const i = draftIndex(b, d.id);
  const last = b.drafts.length - 1;
  return (
    <Menu
      class="draft-switcher"
      menuClass="draft-menu"
      button={(opener) => (
        <>
          <button type="button" class="draft-step" aria-label="Previous draft" title={i > 0 ? `Back to ${b.drafts[i - 1].name}` : "This is the first draft"} disabled={i <= 0} onMouseDown={keep} onClick={() => stepDraft(-1)}>
            ‹
          </button>
          <button type="button" class="draft-name" title="Drafts: import, print, export, compare, title page" {...opener}>
            {d.locked && <LockIcon />}
            <span class="draft-label">{d.name}</span>
            <span class="draft-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          <button type="button" class="draft-step" aria-label="Next draft" title={i < last ? `On to ${b.drafts[i + 1].name}` : "This is the newest draft"} disabled={i >= last} onMouseDown={keep} onClick={() => stepDraft(1)}>
            ›
          </button>
        </>
      )}
    >
      <MenuHeading>Drafts</MenuHeading>
      {b.drafts.map((x) => (
        <MenuCheck radio key={x.id} label={x.name} on={x.id === d.id} keys={shortWhen(x.made)} run={() => showDraft(x.id)}>
          {x.locked && <LockIcon />}
        </MenuCheck>
      ))}
      <hr />
      <MenuAction label="New draft" title={`A copy of ${d.name}, with its notes and open comments`} run={newDraft} />
      <MenuAction label="Import new draft…" title="A script (Final Draft, Fountain, Word, text), or drafts from another project, as new drafts" run={importAny} />
      <hr />
      <MenuAction label="Print…" keys="Ctrl+P" title={`${d.name}, its title page first`} run={printScript} />
      <MenuAction label="Export…" title={`${d.name}, its title page first, as a Final Draft, Fountain or Word file`} run={openExport} />
      <hr />
      <MenuAction label="Compare drafts…" title="Two drafts side by side, scene by scene" disabled={b.drafts.length <= 1} run={() => compareDrafts(b.drafts, i)} />
      <MenuAction label="Title page…" title={d.locked ? "The draft is locked" : `${d.name}'s title page`} disabled={!!d.locked} run={() => (titlePageOpen.value = true)} />
      <MenuAction label="Rename draft…" run={() => (renameDraftOpen.value = true)} />
      <MenuCheck
        label="Lock draft"
        on={!!d.locked}
        title={d.locked ? "Let its script, title page and notes be changed again" : "Keep its script, title page and notes as they are: it can still be commented on"}
        run={toggleLock}
      />
      <MenuAction label="Delete draft…" disabled={b.drafts.length <= 1} run={deleteCurrentDraft} />
    </Menu>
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
