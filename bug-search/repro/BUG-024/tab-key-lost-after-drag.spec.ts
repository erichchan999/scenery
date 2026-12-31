// BUG-024: after a tab is dragged off a tab bar, the first tab chosen in that
// bar with Enter or Space isn't: the press does nothing. Fails while the bug
// is there.

import { test, expect, box } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const tab = (page: Page, name: string) => page.getByRole("tab", { name });
/** The tab the keys go to. */
const active = (page: Page) => page.locator('[role="tab"][data-active="true"]');

/** Side by side with the script on the right and worked in: its tab dragged there, or by Ctrl+\. */
async function sideBySide(page: Page, dragged: boolean) {
  await tab(page, "Script").click();
  if (dragged) {
    const from = await box(page, "#tab-script");
    const view = await box(page, ".view > .side");
    await page.mouse.move(from.x + 12, from.y + 12);
    await page.mouse.down();
    await page.mouse.move(view.x + view.width - 60, view.y + 300, { steps: 6 });
    await page.mouse.up();
  } else await page.keyboard.press("Control+\\");
  await expect(page.locator(".tabbar")).toHaveCount(2);
  await expect(active(page)).toHaveText("Script");
}

for (const [how, dragged] of [
  ["split with Ctrl+\\ (a control: this passes)", false],
  ["split by dragging the Script tab", true],
] as const)
  for (const key of ["Enter", "Space"])
    test(`${how}, ${key} on the Cards tab goes to the cards`, async ({ app: page }) => {
      await sideBySide(page, dragged);
      await tab(page, "Cards").focus();
      await page.keyboard.press(key);
      await expect(active(page)).toHaveText("Cards", { timeout: 2000 });
    });
