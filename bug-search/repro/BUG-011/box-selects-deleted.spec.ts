// BUG-011: a card deleted while a box is being drawn with Shift is selected
// again as the box goes on, though it's gone. Fails while the bug is there.

import { test, expect, box, card } from "../../../e2e/fixtures";

for (const [area, id, pane] of [
  ["scratch area", "s1", ".viewport"],
  ["timeline", "c1", ".pane.timeline"],
] as const) {
  test(`in the ${area}, a card deleted while Shift+drag draws a box isn't selected after`, async ({ app: page }) => {
    await card(page, id).click();
    const p = await box(page, pane);
    // Along the bottom of the area, clear of any card till the end.
    const y = p.y + p.height - 6;
    await page.keyboard.down("Shift");
    await page.mouse.move(p.x + 5, y);
    await page.mouse.down();
    await page.mouse.move(p.x + 60, y - 4, { steps: 3 });
    await page.keyboard.press("Delete");
    await expect(card(page, id)).toHaveCount(0);
    // On up over what's there, so it selects something.
    await page.mouse.move(p.x + p.width - 200, p.y + 60, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    const selected = await page.locator(".pane .selected").count();
    expect(selected).toBeGreaterThan(0);
    await expect(page.locator(".sel-count")).toHaveText(`${selected} selected`);
  });
}
