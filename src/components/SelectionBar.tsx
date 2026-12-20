import { COLORS, type ColorName } from "../model";
import { board, colorSelection, deleteSelection, duplicateSelection, selection } from "../store";
import { colorStyle } from "./CardView";

/** Colour, duplicate and delete for whatever is selected. */
export function SelectionBar() {
  const ids = [...selection.value];
  if (ids.length === 0) return null;
  const cards = board.value.cards;
  const colors = new Set(ids.filter((id) => cards[id]).map((id) => cards[id].color));
  const hasCards = colors.size > 0;
  const shared: ColorName | null | undefined = colors.size === 1 ? [...colors][0] : undefined;

  return (
    <div class="selbar" role="toolbar" aria-label="Selection">
      <span class="sel-count">{ids.length} selected</span>
      {hasCards && (
        <div class="swatches" role="group" aria-label="Colour">
          {[null, ...COLORS].map((c) => (
            <button
              type="button"
              class={`swatch${c ? "" : " none"}`}
              aria-label={c ?? "No colour"}
              title={c ?? "No colour"}
              aria-pressed={shared === c}
              style={colorStyle(c)}
              onClick={() => colorSelection(c)}
            />
          ))}
        </div>
      )}
      <button type="button" title="Duplicate (Ctrl+D)" onClick={duplicateSelection}>
        Duplicate
      </button>
      <button type="button" title="Delete (Delete key)" onClick={deleteSelection}>
        Delete
      </button>
    </div>
  );
}
