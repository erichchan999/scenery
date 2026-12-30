// BUG-016: a look at the project in another tab, nothing changed, comes back
// as an undo step that does nothing, and there's nothing to redo any more, if
// the only comment on it was deleted. Fails while the bug is there; the first
// test, a control, passes either way.

import type { BrowserContext, Page } from "@playwright/test";
import { SERVED, expect, test } from "../../../e2e/fakeFiles";
import { editor, reopenButton, status } from "../../../e2e/fixtures";

const app = (page: Page) => page.locator(".app");
const kept = (page: Page) => expect(status(page)).toHaveAttribute("data-kept", "kept");

/** Look at its cards in another tab, and come back. */
async function lookElsewhere(page: Page, context: BrowserContext) {
  await kept(page);
  const other = await context.newPage();
  await other.goto(SERVED);
  await reopenButton(other).click();
  await other.getByRole("tab", { name: "Cards" }).click();
  await other.waitForTimeout(1000);
  await kept(other);
  await other.close();
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(500);
}

for (const commented of [false, true])
  test(commented ? "the same, after a comment was written and deleted" : "looked at in another tab, Ctrl+Y still does it again (a control: this passes)", async ({ served: page, context }) => {
    await page.getByRole("button", { name: "New project" }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type("INT. DINER");
    if (commented) {
      await page.keyboard.press("Control+Alt+m");
      await page.keyboard.type("Hm");
      await page.keyboard.press("Control+Enter");
      await page.locator(".more button").first().click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
    }
    await editor(page).click();
    await page.keyboard.press("Control+End");
    await page.waitForTimeout(1600); // a pause: what's typed next is a step of its own
    await page.keyboard.type(" - NIGHT");
    await page.keyboard.press("Control+z");
    await expect(editor(page)).toHaveText("INT. DINER");
    await lookElsewhere(page, context);
    await expect.soft(app(page), "there's still something to redo").toHaveAttribute("data-can-redo", "true");
    await page.keyboard.press("Control+y");
    await expect(editor(page)).toHaveText("INT. DINER - NIGHT");
  });
