// BUG-021: a triple-click in a paragraph that goes over to the next page
// selects only the part of it on that page, not the whole line. Fails while
// the bug is there.

import { test, expect, lines } from "../../../e2e/fixtures";
import { AT, caretBeforeTurn, openOverPage, spotBeforeTurn } from "../overPage";

test("a line all on one page: a triple-click and Delete take it out (a control: this passes)", async ({ app: page }) => {
  await openOverPage(page);
  const all = await lines(page);
  await page.locator(".script-text .ln", { hasText: /^Line 20\.$/ }).click({ clickCount: 3, position: { x: 20, y: 6 } });
  await page.keyboard.press("Delete");
  await expect.poll(() => lines(page)).toEqual(all.filter((_, i) => i !== 19));
});

test("a line that goes over to the next page: the same", async ({ app: page }) => {
  await openOverPage(page);
  const all = await lines(page);
  await caretBeforeTurn(page, 0);
  const spot = await spotBeforeTurn(page, 11);
  await page.mouse.click(spot.x, spot.y, { clickCount: 3 });
  await page.keyboard.press("Delete");
  await expect.poll(() => lines(page), { timeout: 2000 }).toEqual(all.filter((_, i) => i !== AT));
});
