import { useLayoutEffect, useRef } from "preact/hooks";
import { exportOpen } from "../dialogs";
import { EXPORT_FORMATS, FORMATS, exportScript, lastExportFormat } from "../exportScriptFile";
import { Modal } from "./Modal";

const close = () => (exportOpen.value = false);

/**
 * The drafts menu → Export…: which kind of file (the title page always goes
 * with it). A click on one exports to it (the
 * Save dialog next, where there is one); the kind last used has the
 * keyboard, so Enter does it again.
 */
export function ExportDialog() {
  const last = lastExportFormat();
  const first = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => first.current?.focus(), []);
  return (
    <Modal title="Export the script" onClose={close}>
      <ul class="export-list">
        {EXPORT_FORMATS.map((f) => (
          <li key={f}>
            <button
              type="button"
              ref={f === last ? first : undefined}
              onClick={() => {
                close();
                void exportScript(f);
              }}
            >
              <span class="export-name">
                {FORMATS[f].name} <span class="export-ext">{FORMATS[f].extension}</span>
              </span>
              <span class="export-use">{FORMATS[f].use}</span>
            </button>
          </li>
        ))}
      </ul>
      <div class="modal-actions">
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
