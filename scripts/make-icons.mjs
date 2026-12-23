// Draws the app icons in public/ from the app's mark (src/logo.svg), using the
// Chrome the tests use. Run again after changing it: node scripts/make-icons.mjs

import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const mark = readFileSync(file("../src/logo.svg"), "utf8");

/** The mark at a size. Maskable icons are cut to a shape by the system, so theirs fills the square, corners and all. */
const svg = (size, maskable) => mark.replace("<svg ", `<svg width="${size}" height="${size}" `).replace(/ rx="[\d.]+"/, maskable ? "" : "$&");

const icons = [
  { name: "icon-192.png", size: 192, maskable: false },
  { name: "icon-512.png", size: 512, maskable: false },
  { name: "icon-maskable-512.png", size: 512, maskable: true },
];

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const { name, size, maskable } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, maskable)}</body>`);
  const path = file(`../public/${name}`);
  await page.locator("svg").screenshot({ path, omitBackground: true });
  console.log("wrote", path);
}
await browser.close();
