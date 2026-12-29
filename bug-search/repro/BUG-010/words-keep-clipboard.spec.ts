// BUG-010: words left selected outside the script (the file's name, a notice)
// keep Ctrl+C, Ctrl+X and Ctrl+V from a card clicked since. Fails while the
// bug is there.

import { test, expect, box, card } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const scenes = (page: Page) => page.locator(".timeline .card");

/** Select a word of the file's name in the top bar, with a double click. */
async function selectFileName(page: Page) {
  const b = await box(page, ".file-name");
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  expect(await page.evaluate(() => String(getSelection()))).not.toBe("");
}

/** Select a word of a notice: that there's nothing to print. */
async function selectNotice(page: Page) {
  await card(page, "c1").hover();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Control+p");
  await page.locator(".banner-text").dblclick({ position: { x: 30, y: 8 } });
  await page.keyboard.press("Control+z");
  await expect(scenes(page)).toHaveCount(12);
}

for (const [what, select] of [
  ["nothing selected (a control: this passes)", async () => {}],
  ["a word of the file's name selected", selectFileName],
  ["a word of a notice selected", selectNotice],
] as const) {
  test(`${what}, then a card clicked: Ctrl+C and Ctrl+V copy the card`, async ({ app: page }) => {
    await select(page);
    await card(page, "c2").click();
    await expect(card(page, "c2")).toHaveClass(/selected/);
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+v");
    await expect(scenes(page)).toHaveCount(13);
  });
}

test("a word of the file's name selected, then a card clicked: Ctrl+X cuts the card", async ({ app: page }) => {
  await selectFileName(page);
  await card(page, "c2").click();
  await page.keyboard.press("Control+x");
  await expect(card(page, "c2")).toHaveCount(0);
});
