// Draws the app icons in public/ from one design, using the Chrome the tests
// use. Run again after changing the design: node scripts/make-icons.mjs

import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

// The tab icon's card (index.html). The blue band runs under the border,
// clipped to the card's shape, so there's no seam where they meet at large sizes.
const card = `
  <defs><clipPath id="card"><rect x="2" y="6" width="28" height="20" rx="3"/></clipPath></defs>
  <rect x="2" y="6" width="28" height="20" rx="3" fill="#23272e"/>
  <rect x="2" y="6" width="28" height="5" fill="#7aa2f7" clip-path="url(#card)"/>
  <rect x="2" y="6" width="28" height="20" rx="3" fill="none" stroke="#7aa2f7" stroke-width="2"/>
  <rect x="7" y="15" width="15" height="2.4" rx="1.2" fill="#e3e5e8"/>
  <rect x="7" y="20" width="10" height="2.4" rx="1.2" fill="#8c94a0"/>`;

/** The card on a dark tile. Maskable icons fill the square and keep the card inside the safe circle. */
const svg = (size, maskable) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">
  <rect width="32" height="32" rx="${maskable ? 0 : 7}" fill="#171a1f"/>
  <g transform="translate(16 16) scale(${maskable ? 0.64 : 0.8}) translate(-16 -16)">${card}</g>
</svg>`;

const icons = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "icon-maskable-512.png", size: 512, maskable: true },
];

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const { file, size, maskable } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, maskable)}</body>`);
  const path = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
  await page.locator("svg").screenshot({ path, omitBackground: true });
  console.log("wrote", path);
}
await browser.close();
