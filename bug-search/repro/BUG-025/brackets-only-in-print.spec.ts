// BUG-025: a parenthetical written without its brackets (another one after the
// first, with Shift+Enter) shows without them, but prints with them; one just
// too long for a row with them takes one row on screen and two in print. Fails
// while the bug is there.

import { test, expect, editor, openScript } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

/** What's seen in the last line of the script: its text, and what the stylesheet puts round it. */
const seen = (page: Page) =>
  editor(page).locator(".ln").last().evaluate((el) => {
    const put = (where: string) => {
      const c = getComputedStyle(el, where).content;
      return c === "none" || c === "normal" ? "" : (JSON.parse(c) as string);
    };
    return put("::before") + el.textContent + put("::after");
  });

/** The rows its last page ends with, in print. */
async function printed(page: Page, rows: number) {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const all = await page.locator("#print-root .script-page .row").allTextContents();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  return all.slice(-rows);
}

/** A name, and "(beat)" under it: the caret's just before its closing bracket. */
async function beat(page: Page) {
  await openScript(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("x");
  await page.keyboard.press("Control+3");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("RUTH");
  await page.keyboard.press("Enter");
  await page.keyboard.type("(beat");
}

test("typed the usual way, it's in brackets in both (a control: this passes)", async ({ app: page }) => {
  await beat(page);
  expect(await seen(page)).toBe("(beat)");
  expect(await printed(page, 1)).toEqual(["(beat)"]);
});

test("another after it, with Shift+Enter: the same", async ({ app: page }) => {
  await beat(page);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("quietly");
  await expect(editor(page).locator(".ln").last()).toHaveAttribute("data-type", "parenthetical");
  expect(await printed(page, 1), "in print").toEqual(["(quietly)"]);
  expect(await seen(page), "on screen").toBe("(quietly)");
});

test("one that fills a row takes as many rows on screen as in print", async ({ app: page }) => {
  await beat(page);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("to Len, who's not looking"); // 25 characters: a row, but for the brackets
  expect(await printed(page, 2), "in print").toEqual(["(to Len, who's not", "looking)"]);
  const last = editor(page).locator(".ln").last();
  const rows = await last.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(rows, "rows on screen").toBe(2);
});
