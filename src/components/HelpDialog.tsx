import { helpOpen } from "../dialogs";
import { Modal } from "./Modal";
import { savesToDisk } from "../files";
import { tab } from "../store";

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
  ["Drag a tab (Cards, Script)", "To the left or right of the page: the two side by side. Onto the other's tabs: one at a time again"],
  ["Click the app's name (top left)", "Close the project and go back to the start screen"],
];

/** Saving and opening: the same on both tabs. */
const FILE_KEYS: [string, string][] = [
  // Where the browser can't write into files, Ctrl+S downloads a copy and there's no Save As.
  ...((savesToDisk
    ? [
        ["Ctrl+S", "Save to the project's file (the first time, choose the file)"],
        ["Ctrl+Shift+S", "Save As: save to a new file and carry on in that one"],
      ]
    : [["Ctrl+S", "Download a copy of the project as a file"]]) as [string, string][]),
  ["Ctrl+O", "Open a project"],
  ["Ctrl+\\", "The two tabs side by side, or back to one at a time"],
];

const KEYS: [string, string][] = [
  ["Tab", "Add a card (or, in the timeline, a section) where the pointer is: type to find it, Enter to add"],
  ["Enter", "Edit the selected card or section"],
  ["Esc", "Finish editing · clear the selection · cancel a drag"],
  ["Delete", "Delete what's selected"],
  ["Ctrl+Z · Ctrl+Y", "Undo · redo (the cards' own: the script keeps its)"],
  ["Ctrl+C · Ctrl+X · Ctrl+V", "Copy · cut · paste"],
  ["Ctrl+D", "Duplicate"],
  ["Ctrl+A", "Select everything in the area under the pointer"],
  ["Ctrl+0", "Fit every card in view, in the area under the pointer (elsewhere, the scratch area)"],
  ...FILE_KEYS,
  ["Ctrl+P", "Export: the beat sheet, to print or save as a PDF"],
  ["?", "This list"],
];

const SCRIPT_TYPING: [string, string][] = [
  ["Enter", "A new line, of what usually comes next: action after a scene, dialogue after a character, action after dialogue"],
  ["Enter on an empty line", "Choose what it is: S scene, A action, C character, P parenthetical, D dialogue, T transition, H shot"],
  ["Shift+Enter", "A new line of the same element"],
  ["Tab · Shift+Tab", "Make the line the next or the previous element, in the toolbar's order"],
  ["Ctrl+1 … Ctrl+7", "Scene · action · character · parenthetical · dialogue · transition · shot (Alt+1 … Alt+7 too)"],
  ["( on an empty line of dialogue", "Start a parenthetical"],
  ["INT. or EXT. at the start of action", "Makes it a scene"],
  ["While suggestions show", "↑ ↓ to choose · Enter to take one and go on · Tab to take one and keep typing · Esc to close them"],
];

const SCRIPT_KEYS: [string, string][] = [
  ["Ctrl+Z · Ctrl+Y", "Undo · redo (the script's own: the cards keep theirs)"],
  ["Ctrl+C · Ctrl+X · Ctrl+V", "Copy · cut · paste (lines copied here keep their elements)"],
  ["Ctrl+A", "Select the whole script"],
  ["Ctrl+wheel · Ctrl+0", "Zoom the page · back to 100%"],
  ...FILE_KEYS,
  ["Ctrl+P", "Print the script, or save it as a PDF"],
  ["Click an element in the toolbar", "Make the line (or the lines selected) that element"],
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

/** Every mouse action and keyboard shortcut of the tab showing, on one sheet. */
export function HelpDialog() {
  const script = tab.value === "script";
  return (
    <Modal title={script ? "Writing the script" : "Mouse and keyboard"} onClose={close} wide>
      <div class="help-columns">
        <section>
          <h3>{script ? "Typing" : "Mouse"}</h3>
          <Table rows={script ? SCRIPT_TYPING : MOUSE} />
        </section>
        <section>
          <h3>Keys</h3>
          <Table rows={script ? SCRIPT_KEYS : KEYS} />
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
