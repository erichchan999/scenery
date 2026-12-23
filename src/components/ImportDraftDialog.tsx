import { useState } from "preact/hooks";
import { importOffer } from "../dialogs";
import { acceptImport, itsNotes } from "../importDraftFile";
import type { DraftImport } from "../importDraft";
import { Modal } from "./Modal";
import { count } from "../words";

const close = () => (importOffer.value = null);

/** After a draft's name: the name it gets here, if that's another, and what it has on it ("as “Draft 1 (Len)” · 2 comments"). */
const what = (p: DraftImport) => [p.as !== p.name && `as “${p.as}”`, itsNotes(p)].filter(Boolean).join(" · ");

/**
 * The drafts menu → Import new draft… with a project file of several
 * drafts: which of them to import, each as a new draft. All of them to
 * begin with.
 */
export function ImportDraftDialog() {
  const offer = importOffer.value!;
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(offer.plan.map((p) => p.id)));
  const all = chosen.size === offer.plan.length;
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const run = () => acceptImport(offer.plan.filter((p) => chosen.has(p.id)).map((p) => p.id));
  return (
    <Modal title={`Import from “${offer.name}”`} onClose={close}>
      <label class="import-all">
        <input
          type="checkbox"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = chosen.size > 0 && !all;
          }}
          onChange={() => setChosen(all ? new Set() : new Set(offer.plan.map((p) => p.id)))}
        />
        All {offer.plan.length} drafts
      </label>
      <ul class="import-list">
        {offer.plan.map((p) => (
          <li key={p.id}>
            <label>
              <input type="checkbox" checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
              <span>
                <b>{p.name}</b> <span class="import-what">{what(p)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn" onClick={close}>
          Cancel
        </button>
        <button type="button" class="btn primary" disabled={chosen.size === 0} onClick={run}>
          {chosen.size === 0 ? "Import" : `Import ${count(chosen.size, "draft")}`}
        </button>
      </div>
    </Modal>
  );
}
