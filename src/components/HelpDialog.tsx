import { helpOpen } from "../dialogs";
import { Modal } from "./Modal";
import { savesToDisk } from "../files";

const close = () => (helpOpen.value = false);

const MOUSE: [string, string][] = [
  ["Click a card", "Select it"],
  ["Click a selected card's text, or double-click", "Edit it"],
  ["Shift+click", "Add to or take out of the selection"],
  ["Drag a card", "Move it, within or between the timeline and scratch area"],
  ["Drag on empty space", "Select what the box touches, in either area (Shift: add to the selection)"],
  ["Double-click empty space", "New card there (in the timeline, a new scene at that spot)"],
  ["Middle-drag", "Move around the scratch area"],
  ["Wheel · Shift+wheel", "Scroll · scroll sideways"],
  ["Ctrl+wheel", "Zoom the timeline or the scratch area, whichever is under the pointer"],
  ["Drag the bar between the areas", "Resize them (double-click it to reset)"],
  ["Click the app's name (top left)", "Close the board and go back to the start screen"],
];

const KEYS: [string, string][] = [
  ["Tab", "Add something where the pointer is, over the timeline or the scratch area: type to find it, Enter to add"],
  ["Enter", "Edit the selected card or section"],
  ["Esc", "Finish editing · clear the selection · cancel a drag"],
  ["Delete", "Delete what's selected"],
  ["Ctrl+Z · Ctrl+Y", "Undo · redo"],
  ["Ctrl+C · Ctrl+X · Ctrl+V", "Copy · cut · paste"],
  ["Ctrl+D", "Duplicate"],
  ["Ctrl+A", "Select everything in the area under the pointer"],
  ["Ctrl+0", "Fit every card in view, in the area under the pointer (elsewhere, the scratch area)"],
  // Where the browser can't write into files, Ctrl+S downloads a copy and there's no Save As.
  ...((savesToDisk
    ? [
        ["Ctrl+S", "Save to the board's file (the first time, choose the file)"],
        ["Ctrl+Shift+S", "Save As: save to a new file and carry on in that one"],
      ]
    : [["Ctrl+S", "Download a copy of the board as a file"]]) as [string, string][]),
  ["Ctrl+O", "Open a board"],
  ["Ctrl+P", "Export: the beat sheet, to print or save as a PDF"],
  ["?", "This list"],
];

const Table = ({ rows }: { rows: [string, string][] }) => (
  <table class="help-table">
    <tbody>
      {rows.map(([what, does]) => (
        <tr key={what}>
          <th>{what}</th>
          <td>{does}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** Every mouse action and keyboard shortcut, on one sheet. */
export function HelpDialog() {
  return (
    <Modal title="Mouse and keyboard" onClose={close} wide>
      <div class="help-columns">
        <section>
          <h3>Mouse</h3>
          <Table rows={MOUSE} />
        </section>
        <section>
          <h3>Keys</h3>
          <Table rows={KEYS} />
        </section>
      </div>
      <div class="modal-actions">
        <button type="button" class="primary" onClick={close}>
          Close
        </button>
      </div>
    </Modal>
  );
}

export function HelpButton() {
  return (
    <button type="button" class="help-button" aria-label="Mouse and keyboard help" title="Mouse and keyboard (?)" onClick={() => (helpOpen.value = true)}>
      ?
    </button>
  );
}
