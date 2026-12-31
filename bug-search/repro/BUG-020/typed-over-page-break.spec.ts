// BUG-020: in a paragraph that goes over to the next page, typing over what's
// selected up to the page break leaves a line break there on screen that's not
// in the script: the rest of the paragraph starts a new row. Fails while the
// bug is there.

import { test, expect, line } from "../../../e2e/fixtures";
import { AT, PARAGRAPH, caretBeforeTurn, openOverPage, spotBeforeTurn } from "../overPage";
import type { Page } from "@playwright/test";

/** What each row of the paragraph starts with, on screen. */
const onScreen = (page: Page) =>
  line(page, AT).evaluate((el) => {
    const rows: string[] = [];
    let y = -Infinity;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null)
      for (let i = 0; i < t.length; i++) {
        if (t.data[i] === " ") continue;
        const r = document.createRange();
        r.setStart(t, i);
        r.setEnd(t, i + 1);
        const b = r.getBoundingClientRect();
        if (b.top > y + b.height / 2) rows.push("");
        y = Math.max(y, b.top);
        if (rows[rows.length - 1].length < 12) rows[rows.length - 1] += t.data[i];
      }
    return rows;
  });

/** ...and in print. */
async function inPrint(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const rows = await page.locator("#print-root .script-page:not(.title-page) .row").allTextContents();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  const from = rows.lastIndexOf("Line 21.") + 1;
  return rows.slice(from, rows.lastIndexOf("The end.")).filter((r) => r.trim()).map((r) => r.replace(/ /g, "").slice(0, 12));
}

/** Its rows are the same on screen and in print, with no line break in it that isn't at its end. */
async function expectSameRows(page: Page) {
  const printed = await inPrint(page);
  await expect.poll(() => onScreen(page), { timeout: 2000 }).toEqual(printed);
}

test("typed just past the page break with nothing selected (a control: this passes)", async ({ app: page }) => {
  await openOverPage(page);
  await caretBeforeTurn(page, 0);
  await page.keyboard.type("Oh. ");
  await expect(line(page, AT)).toContainText("Oh. Thing");
  await expectSameRows(page);
});

test("the part on page 1 selected with a triple-click, and typed over", async ({ app: page }) => {
  await openOverPage(page);
  await caretBeforeTurn(page, 0);
  const spot = await spotBeforeTurn(page, 11); // "here"
  await page.mouse.click(spot.x, spot.y, { clickCount: 3 });
  await page.keyboard.type("Oh. ");
  await expect(line(page, AT)).toContainText("Oh. ");
  await expectSameRows(page);
});

test("Shift+→ at the end of page 1, and typed over", async ({ app: page }) => {
  await openOverPage(page);
  const at = await caretBeforeTurn(page, 0);
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.type("Oh. ");
  await expect(line(page, AT)).toContainText(`${PARAGRAPH.slice(at - 5, at)}Oh. `);
  await expectSameRows(page);
});
