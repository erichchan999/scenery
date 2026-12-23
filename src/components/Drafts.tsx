// The Script tab's drafts: which one is being worked on, a step back or on
// to the next; making, importing, comparing, renaming and deleting them;
// and what's done with the one being worked on (printing it, exporting it,
// its title page). See SCOPE.md, "Drafts".

import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { board, currentDraft, deleteDraft, draftId, newDraft, renameDraft, showDraft, stepDraft, toggleLock } from "../store";
import { draftIndex } from "../drafts";
import { ask, compareOpen, renameDraftOpen, titlePageOpen } from "../dialogs";
import { importAny } from "../importScriptFile";
import { printScript } from "../print";
import { openExport } from "../exportScriptFile";
import { keep } from "../dom";
import { count } from "../words";
import { Modal } from "./Modal";
import { Menu, MenuAction, MenuCheck, MenuHeading } from "./Menu";
import { Caret, ChevronLeftIcon, ChevronRightIcon, CompareIcon, DeleteIcon, ExportIcon, ImportIcon, LockIcon, LockedIcon, NewIcon, PrintIcon, RenameIcon, TitlePageIcon } from "./icons";
import { shortWhen } from "./When";

/** Delete the draft being worked on, if that's what's meant; the last one can't go. */
async function deleteCurrentDraft() {
  const d = currentDraft();
  if (board.value.drafts.length <= 1) return;
  const { notes, comments } = d;
  const its = [notes.length && count(notes.length, "note"), comments.length && count(comments.length, "comment")].filter(Boolean).join(" and ");
  const goes = notes.length + comments.length === 1 ? "goes" : "go";
  const detail = `${its && `Its ${its} ${goes} with it. `}This can't be undone.`;
  if (await ask({ title: `Delete “${d.name}”?`, detail, action: "Delete draft" })) deleteDraft(d.id);
}

/** Compare the draft being worked on with the one before it (the first, with the one after it). */
function compareDrafts(drafts: readonly { id: string }[], i: number) {
  compareOpen.value = i > 0 ? { older: drafts[i - 1].id, newer: drafts[i].id } : { older: drafts[0].id, newer: drafts[1].id };
}

/**
 * The drafts to choose from. They scroll by themselves when there are many,
 * so that what's done with one is always there under them; opened, the one
 * being worked on is in sight.
 */
function DraftList() {
  const b = board.value;
  const current = currentDraft(b).id;
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = list.current!;
    const on = el.querySelector<HTMLElement>('[aria-checked="true"]')!;
    el.scrollTop = on.offsetTop - (el.clientHeight - on.offsetHeight) / 2;
  }, []);
  return (
    <div ref={list} class="draft-list" role="group" aria-label="Drafts">
      {b.drafts.map((x) => (
        <MenuCheck radio key={x.id} label={x.name} title={x.locked ? `${x.name} (locked)` : x.name} on={x.id === current} keys={shortWhen(x.made)} run={() => showDraft(x.id)}>
          {x.locked && <LockIcon />}
        </MenuCheck>
      ))}
    </div>
  );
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
      label="Drafts"
      button={(opener) => (
        <>
          <button type="button" class="icon-btn draft-step" aria-label="Previous draft" title={i > 0 ? `Back to ${b.drafts[i - 1].name}` : "This is the first draft"} disabled={i <= 0} onMouseDown={keep} onClick={() => stepDraft(-1)}>
            <ChevronLeftIcon />
          </button>
          <button type="button" class="bar-btn draft-name" title="Drafts: import, print, export, compare, title page" {...opener}>
            {d.locked && <LockIcon />}
            <span class="draft-label">{d.name}</span>
            <Caret />
          </button>
          <button type="button" class="icon-btn draft-step" aria-label="Next draft" title={i < last ? `On to ${b.drafts[i + 1].name}` : "This is the newest draft"} disabled={i >= last} onMouseDown={keep} onClick={() => stepDraft(1)}>
            <ChevronRightIcon />
          </button>
        </>
      )}
    >
      <MenuHeading>Drafts</MenuHeading>
      <DraftList />
      <hr />
      <MenuAction icon={<NewIcon />} label="New draft" title={`A copy of ${d.name}, with its notes and open comments`} run={newDraft} />
      <MenuAction icon={<ImportIcon />} label="Import new draft…" title="A script (Final Draft, Fountain, Word, text), or drafts from another project, as new drafts" run={importAny} />
      <hr />
      <MenuAction icon={<PrintIcon />} label="Print…" keys="Ctrl+P" title={`${d.name}, its title page first`} run={printScript} />
      <MenuAction icon={<ExportIcon />} label="Export…" title={`${d.name}, its title page first, as a Final Draft, Fountain or Word file`} run={openExport} />
      <hr />
      <MenuAction icon={<CompareIcon />} label="Compare drafts…" title="Two drafts side by side, scene by scene" disabled={b.drafts.length <= 1} run={() => compareDrafts(b.drafts, i)} />
      <MenuAction icon={<TitlePageIcon />} label="Title page…" title={d.locked ? "The draft is locked" : `${d.name}'s title page`} disabled={!!d.locked} run={() => (titlePageOpen.value = true)} />
      <MenuAction icon={<RenameIcon />} label="Rename draft…" run={() => (renameDraftOpen.value = true)} />
      <MenuCheck
        icon={<LockedIcon />}
        label="Lock draft"
        on={!!d.locked}
        title={d.locked ? "Let its script, title page and notes be changed again" : "Keep its script, title page and notes as they are: it can still be commented on"}
        run={toggleLock}
      />
      <MenuAction danger icon={<DeleteIcon />} label="Delete draft…" disabled={b.drafts.length <= 1} run={deleteCurrentDraft} />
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
          <input ref={input} class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" onClick={closeRename}>
            Cancel
          </button>
          <button type="submit" class="btn primary" disabled={!name.trim()}>
            Rename
          </button>
        </div>
      </form>
    </Modal>
  );
}
