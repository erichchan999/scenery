import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { exportOpen } from "../dialogs";
import { EXPORT_FORMATS, FORMATS, exportScript, lastExportFormat, type ExportFormat } from "../exportScriptFile";
import { FinalDraftIcon, PlainTextIcon, WordIcon } from "./icons";
import { Modal } from "./Modal";

const close = () => (exportOpen.value = false);

const ICONS: Record<ExportFormat, JSX.Element> = {
  fdx: <FinalDraftIcon size={22} />,
  fountain: <PlainTextIcon size={22} />,
  docx: <WordIcon size={22} />,
};

/**
 * The drafts menu → Export…: which kind of file (the title page always goes
 * with it). A click on one exports to it (the Save dialog next, where there
 * is one); the kind last used has the keyboard, so Enter does it again.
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
              <span class="export-icon">{ICONS[f]}</span>
              <span class="export-what">
                <span class="export-name">
                  {FORMATS[f].name} <span class="export-ext">{FORMATS[f].extension}</span>
                </span>{" "}
                <span class="export-use">{FORMATS[f].use}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn" onClick={close}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
