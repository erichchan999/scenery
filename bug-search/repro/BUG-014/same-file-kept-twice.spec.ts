// BUG-014: where files can't be written, opening a file again keeps another
// copy of it if the first has only been looked at. Fails while the bug is
// there; the first test, a control, passes either way.

import type { Page } from "@playwright/test";
import { SERVED, expect } from "../../../e2e/fakeFiles";
import { boardNames, fare, reopenButton, status } from "../../../e2e/fixtures";
import { test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // As Firefox and Safari look to the app (see e2e/browser.spec.ts).
  await page.addInitScript(() => {
    for (const name of ["showOpenFilePicker", "showSaveFilePicker", "showDirectoryPicker"]) {
      delete (window as unknown as Record<string, unknown>)[name];
      delete (Window.prototype as unknown as Record<string, unknown>)[name];
    }
  });
  await page.goto(SERVED);
});

/** Open the file, look at it, and go back to the start screen, nothing changed. */
async function openAndClose(page: Page, text: string, look = async () => {}) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open project…" }).click();
  await (await chooser).setFiles({ name: "Fare.scenery", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  await look();
  await page.waitForTimeout(1000); // what's looked at is kept 0.8 s after
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
  await expect(page.getByRole("img", { name: "Not saved" })).toHaveCount(0);
  await page.getByRole("button", { name: "Scenery", exact: true }).click();
  await expect(reopenButton(page)).toBeVisible();
}

test("opened twice, it's kept once (a control: this passes)", async ({ page }) => {
  await openAndClose(page, fare());
  await openAndClose(page, fare());
  await expect(boardNames(page)).toHaveCount(1);
});

test("...and after a look at the script in between", async ({ page }) => {
  await openAndClose(page, fare(), () => page.getByRole("tab", { name: "Script" }).click());
  await openAndClose(page, fare());
  await expect(boardNames(page)).toHaveCount(1);
});

test("...and if it was left side by side, where the script's page makes itself fit", async ({ page }) => {
  const file = JSON.parse(fare());
  file.view.groups = [["script"], ["cards"]];
  await openAndClose(page, JSON.stringify(file));
  await openAndClose(page, JSON.stringify(file));
  await expect(boardNames(page)).toHaveCount(1);
});
