import type { Preview } from "../summary";
import { colorStyle } from "./CardView";

/** How wide a card can be drawn, in pixels, the widest first. */
const WIDTHS = [54, 43, 34, 29, 25, 22, 19, 16];
const GAP = 4;
/** Between two rows with a divider between them. */
const PARTED = 8;
/** From one line of writing on a card to the next. */
const PITCH = 4;

/** The biggest size rows of so many cards all fit in `width` by `height` at. At the smallest, the last of a great many are cut off. */
export function cardSize(rows: readonly number[], width: number, height: number) {
  const sizes = WIDTHS.map((w) => ({ w, h: Math.round(w * 0.64) }));
  const fits = ({ w, h }: (typeof sizes)[number]) => {
    const across = Math.floor((width + GAP) / (w + GAP));
    const lines = rows.reduce((sum, n) => sum + Math.ceil(n / across), 0);
    return lines * (h + GAP) - GAP + (rows.length - 1) * (PARTED - GAP) <= height;
  };
  return sizes.find(fits) ?? sizes[sizes.length - 1];
}

function Cards({ rows, width, height }: { rows: Preview["rows"]; width: number; height: number }) {
  const { w, h } = cardSize(rows.map((r) => r.length), width, height);
  /** The writing on a card: so many whole lines, and part of one, by quarters (less would be a speck). */
  const writing = (ink: number) => {
    const quarters = Math.round(ink * Math.floor((h - 6) / PITCH) * 4);
    return { "--full": Math.floor(quarters / 4), "--last": (quarters % 4) / 4 };
  };
  return (
    <span class="preview-cards" style={{ "--w": `${w}px`, "--h": `${h}px` }}>
      {rows.map((row, i) => (
        <span class="preview-row" key={i}>
          {row.map((c, j) => (
            <span class="preview-card" key={j} style={{ ...colorStyle(c.color), ...writing(c.ink) }} />
          ))}
        </span>
      ))}
    </span>
  );
}

/**
 * A project in small, on a desk: its cards in their rows, and beside them
 * the top of its script's first page; or one of them alone, or a blank page.
 * `tagged`: something's written over its bottom left corner.
 */
export function ProjectPreview({ rows, script, tagged }: Preview & { tagged: boolean }) {
  return (
    <span class="preview" aria-hidden="true">
      {rows.length > 0 && <Cards rows={rows} width={script.length > 0 ? 112 : 232} height={tagged ? 116 : 144} />}
      {(script.length > 0 || rows.length === 0) && (
        <span class="preview-page">
          <span class="preview-script">
            {script.map((l, i) => (
              <span key={i} data-type={l.type}>
                {l.text}
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
