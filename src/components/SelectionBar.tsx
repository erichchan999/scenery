import { COLORS, type ColorName } from "../model";
import { board, colorSelection, deleteSelection, duplicateSelection, selection } from "../store";
import { keep } from "../dom";
import { colorStyle } from "./CardView";
import { DeleteIcon, DuplicateIcon, NoColourIcon } from "./icons";

/**
 * Colour, duplicate and delete for whatever is selected. In a narrow window
 * its words go, and the icons stay (cards.css). Pressed, nothing in it takes
 * the keyboard: Enter then writes on the card, not presses it again.
 */
export function SelectionBar() {
  const ids = [...selection.value];
  if (ids.length === 0) return null;
  const cards = board.value.cards;
  const colors = new Set(ids.filter((id) => cards[id]).map((id) => cards[id].color));
  const hasCards = colors.size > 0;
  const shared: ColorName | null | undefined = colors.size === 1 ? [...colors][0] : undefined;

  return (
    <div class="selbar" role="toolbar" aria-label="Selection" onMouseDown={keep}>
      <span class="sel-count">
        {ids.length}
        <span> selected</span>
      </span>
      {hasCards && (
        <div class="swatches" role="group" aria-label="Colour">
          {[null, ...COLORS].map((c) => (
            <button
              type="button"
              class="swatch"
              aria-label={c ?? "No colour"}
              title={c ? c[0].toUpperCase() + c.slice(1) : "No colour"}
              aria-pressed={shared === c}
              style={colorStyle(c)}
              onClick={() => colorSelection(c)}
            >
              {!c && <NoColourIcon size={18} />}
            </button>
          ))}
        </div>
      )}
      <button type="button" class="bar-btn" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={duplicateSelection}>
        <DuplicateIcon />
        <span>Duplicate</span>
      </button>
      <button type="button" class="bar-btn danger" aria-label="Delete" title="Delete (Delete key)" onClick={deleteSelection}>
        <DeleteIcon />
        <span>Delete</span>
      </button>
    </div>
  );
}
