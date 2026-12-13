// Draws the Sketch theme's hand-drawn shapes with rough.js (the library
// Excalidraw draws with) and writes them into src/themes/sketch-shapes.css as
// data: URIs, so the page draws them as plain images: nothing to compute as
// you pan, zoom or drag. Run again after changing them:
//   node scripts/make-sketch.mjs
//
// Each line is drawn once, as Excalidraw's own shapes look: rough.js
// otherwise goes over every line twice, which reads as a double line.

import rough from "roughjs";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const INK = "#1e1e1e";
/** How many differently drawn cards there are: LOOKS in src/components/CardView.tsx. */
const LOOKS = 6;
/** Drawn at a timeline card's size (model.ts); bigger cards stretch the straight middle of each edge. */
const W = 176;
const H = 112;
/** Room between the card's box and its outline, for the stroke to wander. */
const INSET = 5;
/** The outline's corner radius. */
const RADIUS = 12;
/** The corners border-image keeps unstretched: the inset and the rounded corner, with room to wobble. */
const SLICE = 20;

const gen = rough.generator();

/**
 * One pass, the corners where they should be, and only a slight unevenness:
 * no bowing, which bends whole edges in and out and makes the cards look warped.
 */
const HAND = { roughness: 0.4, bowing: 0, disableMultiStroke: true, preserveVertices: true };

/** One decimal place is plenty, and keeps the stylesheet small. */
const tidy = (d) => d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10));

const paths = (drawable, attrs) =>
  gen
    .toPaths(drawable)
    .map((p) => `<path d="${tidy(p.d)}" ${attrs}/>`)
    .join("");

const svg = (w, h, body, stretch = false) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${stretch ? ' preserveAspectRatio="none"' : ""}>${body}</svg>`;

/** A CSS url() holding the SVG. Quotes and # are escaped; spaces and a few other safe characters are left readable. */
const url = (s) =>
  `url("data:image/svg+xml,${encodeURIComponent(s).replace(/%20/g, " ").replace(/%2C/g, ",").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/")}")`;

/** A rounded rectangle as one path, the way Excalidraw draws its rounded rectangles. */
function roundedRect(x, y, w, h, r) {
  return [
    `M ${x + r} ${y}`,
    `L ${x + w - r} ${y}`,
    `Q ${x + w} ${y}, ${x + w} ${y + r}`,
    `L ${x + w} ${y + h - r}`,
    `Q ${x + w} ${y + h}, ${x + w - r} ${y + h}`,
    `L ${x + r} ${y + h}`,
    `Q ${x} ${y + h}, ${x} ${y + h - r}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y}, ${x + r} ${y}`,
  ].join(" ");
}

const card = roundedRect(INSET, INSET, W - 2 * INSET, H - 2 * INSET, RADIUS);
const looks = Array.from({ length: LOOKS }, (_, i) => {
  const outline = gen.path(card, { ...HAND, seed: 11 + i * 7, strokeWidth: 1.7, stroke: INK });
  const outlineSvg = svg(W, H, paths(outline, `fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"`));
  return `:root[data-theme="sketch"] .card[data-look="${i}"] { --sketch-outline: ${url(outlineSvg)}; }`;
});

// A section's rule: one long wobbly line, stretched to the timeline's width
// with its stroke kept thin. A mask, so it takes the theme's colours.
const RW = 600;
const rule = gen.line(2, 5, RW - 2, 5, { ...HAND, seed: 7, roughness: 1.2, bowing: 3, strokeWidth: 1.5 });
const ruleSvg = svg(
  RW,
  10,
  paths(rule, `fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" vector-effect="non-scaling-stroke"`),
  true,
);

const css = `/* Made by scripts/make-sketch.mjs: change that and run it again, rather than editing this. */

${looks.join("\n\n")}

:root[data-theme="sketch"] {
  --sketch-slice: ${SLICE};
  --sketch-inset: ${INSET}px;
  --sketch-radius: ${RADIUS}px;
  --sketch-rule: ${url(ruleSvg)};
}
`;

const out = fileURLToPath(new URL("../src/themes/sketch-shapes.css", import.meta.url));
writeFileSync(out, css);
console.log(`Wrote ${out} (${(css.length / 1024).toFixed(1)} KB)`);
