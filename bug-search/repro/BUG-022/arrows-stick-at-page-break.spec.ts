// BUG-022: where a paragraph goes over to the next page, → and ← need
// pressing three times more to get past the page break: the caret stays where
// it is in the text. Fails while the bug is there.

import { test, expect } from "../../../e2e/fixtures";
import { caretBeforeTurn, offsetInLine, openOverPage } from "../overPage";
import type { Page } from "@playwright/test";

/** Where the caret is in the paragraph after each press of a key, counted from `from`. */
async function presses(page: Page, key: string, times: number, from: number) {
  const out: number[] = [];
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    out.push((await offsetInLine(page)) - from);
  }
  return out;
}

test("→ inside a page goes on a letter at a time (a control: this passes)", async ({ app: page }) => {
  await openOverPage(page);
  const turn = await caretBeforeTurn(page, 10);
  expect(await presses(page, "ArrowRight", 6, turn)).toEqual([-9, -8, -7, -6, -5, -4]);
});

test("→ goes over the page break a letter at a time", async ({ app: page }) => {
  await openOverPage(page);
  const turn = await caretBeforeTurn(page, 2);
  expect(await presses(page, "ArrowRight", 6, turn)).toEqual([-1, 0, 1, 2, 3, 4]);
});

test("← comes back over it a letter at a time", async ({ app: page }) => {
  await openOverPage(page);
  const turn = await caretBeforeTurn(page, 0);
  await page.evaluate(() => getSelection()!.collapse(document.querySelector(".page-turn")!.nextSibling, 3));
  expect(await presses(page, "ArrowLeft", 6, turn)).toEqual([2, 1, 0, -1, -2, -3]);
});

test("Shift+→ selects over it a letter at a time", async ({ app: page }) => {
  await openOverPage(page);
  const turn = await caretBeforeTurn(page, 2);
  expect(await presses(page, "Shift+ArrowRight", 6, turn)).toEqual([-1, 0, 1, 2, 3, 4]);
});
