import { helpOpen } from "../dialogs";
import { Modal } from "./Modal";
import { savesToDisk } from "../files";
import { tab } from "../store";

const close = () => (helpOpen.value = false);

const MOUSE: [string, string][] = [
  ["Click a card", "Select it"],
  ["Click it again, or double-click", "Edit it"],
  ["Shift+click", "Add to or remove from the selection"],
  ["Drag a card", "Move it"],
  ["Drag on empty space", "Box-select (Shift adds)"],
  ["Double-click empty space", "New card (in the timeline, a scene)"],
  ["Middle-drag", "Pan the scratch area"],
  ["Wheel · Shift+wheel", "Scroll · scroll sideways"],
  ["Ctrl+wheel", "Zoom the area under the pointer"],
  ["Drag the bar between the areas", "Resize (double-click resets)"],
  ["Drag a tab to a side", "Cards and script side by side"],
  ["Click the app's name", "Close the project"],
];

/** Saving and opening: the same on both tabs. */
const FILE_KEYS: [string, string][] = [
  // Where the browser can't write into files, Ctrl+S downloads a copy and there's no Save As.
  ...((savesToDisk
    ? [
        ["Ctrl+S", "Save"],
        ["Ctrl+Shift+S", "Save As"],
      ]
    : [["Ctrl+S", "Download a copy"]]) as [string, string][]),
  ["Ctrl+O", "Open"],
  ["Ctrl+\\", "Side by side · one at a time"],
];

const KEYS: [string, string][] = [
  ["Tab", "Add a card or section at the pointer"],
  ["Enter", "Edit the selected card or section"],
  ["Esc", "Finish editing · deselect · cancel a drag"],
  ["Delete", "Delete the selection"],
  ["Ctrl+Z · Ctrl+Y", "Undo · redo (cards only)"],
  ["Ctrl+C · Ctrl+X · Ctrl+V", "Copy · cut · paste"],
  ["Ctrl+D", "Duplicate"],
  ["Ctrl+A", "Select all in the area under the pointer"],
  ["Ctrl+0", "Fit all the cards in view"],
  ...FILE_KEYS,
  ["Ctrl+P", "Print the beat sheet"],
  ["?", "This list"],
];

const SCRIPT_TYPING: [string, string][] = [
  ["Enter", "New line of whatever usually comes next"],
  ["Enter on an empty line", "Choose its element"],
  ["Shift+Enter", "New line of the same element"],
  ["Tab · Shift+Tab", "Next · previous element"],
  ["Ctrl+1 … Ctrl+7", "Set the element, in toolbar order (or Alt)"],
  ["( on an empty dialogue line", "Start a parenthetical"],
  ["INT. or EXT. in action", "Makes it a scene"],
  ["Suggestions", "↑ ↓ choose · Enter or Tab take · Esc close"],
];

const SCRIPT_COMMENTS: [string, string][] = [
  ["Ctrl+Alt+M", "Comment on the selection (or the line)"],
  ["Ctrl+Alt+N", "A note on the selection (or the element)"],
  ["Script · Image · Spotify", "Put some in what you're writing (or paste it)"],
  ["Ctrl+Enter · Esc", "Post it · leave it unwritten"],
  ["‹ ›  beside the draft", "The draft before · after"],
];

const SCRIPT_KEYS: [string, string][] = [
  ["Ctrl+Z · Ctrl+Y", "Undo · redo (script only)"],
  ["Ctrl+C · Ctrl+X · Ctrl+V", "Copy · cut · paste"],
  ["Ctrl+A", "Select the whole script"],
  ["Ctrl+wheel · Ctrl+0", "Zoom · back to 100%"],
  ...FILE_KEYS,
  ["Ctrl+P", "Print the script"],
  ["Drop a script file", "Import it (.fdx, .fountain, .txt)"],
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
          {script && (
            <>
              <h3 class="help-more">Drafts, notes and comments</h3>
              <Table rows={SCRIPT_COMMENTS} />
            </>
          )}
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
