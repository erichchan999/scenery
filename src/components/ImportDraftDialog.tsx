import { useState } from "preact/hooks";
import { importOffer } from "../dialogs";
import { acceptImport, countText } from "../importDraftFile";
import { notice } from "../files";
import { showTab } from "../store";
import type { DraftImport } from "../importDraft";
import { Modal } from "./Modal";

const close = () => (importOffer.value = null);

/** What importing one draft brings: "2 new comments, 1 new reply". */
function brings(p: DraftImport): string {
  if (p.kind === "new") {
    const with_ = [p.notes && countText(p.notes, "note", "notes"), p.comments && countText(p.comments, "comment", "comments")].filter(Boolean);
    return with_.length ? `, with its ${with_.join(" and ")}` : "";
  }
  return [
    p.notes && countText(p.notes, "new note", "new notes"),
    p.comments && countText(p.comments, "new comment", "new comments"),
    p.replies && countText(p.replies, "new reply", "new replies"),
    p.changed && countText(p.changed, "changed there since", "changed there since"),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Import draft…: each of the file's drafts, what importing it would do, and which to import. */
export function ImportDraftDialog() {
  const offer = importOffer.value!;
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(offer.plan.filter((p) => !p.nothing && !p.deleted).map((p) => p.id)));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const run = () => {
    const ids = offer.plan.filter((p) => chosen.has(p.id)).map((p) => p.id);
    const d = acceptImport(ids);
    if (!d) return;
    showTab("script");
    notice.value = `Imported from “${offer.name}”. Ctrl+Z on the Script tab takes it back.`;
  };
  return (
    <Modal title="Import draft" onClose={close}>
      <p class="import-from">
        From <b>{offer.name}</b>:
      </p>
      <ul class="import-list">
        {offer.plan.map((p) => (
          <li key={p.id} class={p.nothing ? "nothing" : ""}>
            <label>
              <input type="checkbox" checked={chosen.has(p.id)} disabled={p.nothing} onChange={() => toggle(p.id)} />
              <span>
                <b>{p.name}</b>
                {" — "}
                {p.kind === "same" ? (
                  p.nothing ? (
                    <>the same as “{p.as}” here, with nothing new on it</>
                  ) : (
                    <>
                      the same as “{p.as}” here: {brings(p)}
                    </>
                  )
                ) : (
                  <>
                    {p.deleted ? "deleted here since; " : ""}a new draft, “{p.as}”{brings(p)}
                  </>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p class="import-note">A draft that's the same as one here brings only what's new on it. Nothing here is taken out or written over; Ctrl+Z on the Script tab takes it all back.</p>
      <div class="modal-actions">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button type="button" class="primary" disabled={chosen.size === 0} onClick={run}>
          Import
        </button>
      </div>
    </Modal>
  );
}
