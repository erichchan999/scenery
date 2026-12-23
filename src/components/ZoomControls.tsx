import { keep } from "../dom";
import { MinusIcon, PlusIcon } from "./icons";

/** How much one press of − or + zooms. */
const ZOOM_STEP = 1.25;

interface Props {
  /** The toolbar's name, for screen readers. */
  label: string;
  zoom: number;
  zoomTo: (zoom: number) => void;
  fit: () => void;
  /** Names of the − and + buttons, and the Fit button's tooltip. */
  outLabel: string;
  inLabel: string;
  fitTitle: string;
}

/** − · percentage (back to 100%) · + · Fit: the scratch area's, the timeline's and the script page's zoom buttons. */
export function ZoomControls({ label, zoom, zoomTo, fit, outLabel, inLabel, fitTitle }: Props) {
  return (
    <div class="zoom-controls" role="toolbar" aria-label={label} onMouseDown={keep}>
      <button type="button" title={`${outLabel} (Ctrl+wheel)`} aria-label={outLabel} onClick={() => zoomTo(zoom / ZOOM_STEP)}>
        <MinusIcon />
      </button>
      <button type="button" class="pct" title="Back to 100%" onClick={() => zoomTo(1)}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" title={`${inLabel} (Ctrl+wheel)`} aria-label={inLabel} onClick={() => zoomTo(zoom * ZOOM_STEP)}>
        <PlusIcon />
      </button>
      <button type="button" title={fitTitle} onClick={fit}>
        Fit
      </button>
    </div>
  );
}
