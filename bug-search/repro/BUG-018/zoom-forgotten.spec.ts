// BUG-018 (unverified, see BUGS.md): the script's page, made narrower to fit
// side by side, doesn't grow back to the zoom it had once the project's been
// closed and opened again. The first test, a control, passes either way.

import type { Page } from "@playwright/test";
import { expect, test } from "../../../e2e/fakeFiles";
import { editor, reopenButton, status } from "../../../e2e/fixtures";

const zoom = (page: Page) => page.locator(".script-toolbar .zoom-controls .pct");

for (const reopened of [false, true])
  test(reopened ? "...and closed and opened again in between" : "side by side and back: 100% again (a control: this passes)", async ({ served: page }) => {
    await page.getByRole("button", { name: "New project" }).click();
    await expect(editor(page)).toBeFocused();
    await expect(zoom(page)).toHaveText("100%");
    await page.keyboard.press("Control+\\");
    await expect(zoom(page)).not.toHaveText("100%");
    if (reopened) {
      await page.waitForTimeout(1000);
      await expect(status(page)).toHaveAttribute("data-kept", "kept");
      await page.getByRole("button", { name: "Scenery", exact: true }).click();
      await reopenButton(page).click();
      await expect(zoom(page)).not.toHaveText("100%");
    }
    await page.keyboard.press("Control+\\");
    await expect(zoom(page)).toHaveText("100%");
  });
