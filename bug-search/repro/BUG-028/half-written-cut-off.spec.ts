// BUG-028: with a comment or note being written, going side by side makes its
// card narrower, so it takes more rows; its box stays as tall as it was, and
// the last rows can't be seen. The last two fail while the bug is there.

import { test, expect, openScript } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const LONG = "The street where they first meet, in the rain, long after the last bus has gone and the shops have all put their shutters down for the night. ".repeat(2).trim();
const box = (page: Page) => page.locator(".writing[data-id=new] textarea").first();
/** How much of what's written is below the foot of its box, which doesn't scroll, in pixels. */
const hidden = (page: Page) => box(page).evaluate((el) => el.scrollHeight - el.clientHeight);

async function write(page: Page, keys: string) {
  await openScript(page);
  await page.keyboard.press(keys);
  await expect(box(page)).toBeFocused();
  await page.keyboard.insertText(LONG);
}

test("written side by side, all of it shows (a control: this passes)", async ({ app: page }) => {
  await openScript(page);
  await page.keyboard.press("Control+\\");
  await expect(page.getByRole("tablist")).toHaveCount(2);
  await write(page, "Control+Alt+m");
  expect(await hidden(page)).toBe(0);
});

for (const [what, keys] of [["a comment", "Control+Alt+m"], ["a note", "Control+Alt+n"]])
  test(`${what} half written, then gone side by side: all of it still shows`, async ({ app: page }) => {
    await write(page, keys);
    expect(await hidden(page)).toBe(0);
    await page.keyboard.press("Control+\\");
    await expect(page.getByRole("tablist")).toHaveCount(2);
    await expect.poll(() => hidden(page), { timeout: 2000 }).toBe(0);
  });
