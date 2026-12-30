// BUG-017 (unverified, see BUGS.md): permission to edit the file refused, then
// given with Allow saving: a version changed outside meanwhile isn't loaded.
// Fails as things are.

import type { Page } from "@playwright/test";
import { SAMPLE_FILE, controls, expect, openSampleBoard, readFile, test, writeFile } from "../../../e2e/fakeFiles";
import { reopenButton } from "../../../e2e/fixtures";

const title = (page: Page) => page.locator(".board-title");

test("Allow saving: the file's version is loaded, as on opening it with permission", async ({ served: page }) => {
  await openSampleBoard(page);
  await page.getByRole("button", { name: "Scenery", exact: true }).click();
  await expect(reopenButton(page)).toBeVisible();
  const changed = { ...JSON.parse(await readFile(page, SAMPLE_FILE)), title: "Changed outside" };
  await writeFile(page, SAMPLE_FILE, JSON.stringify(changed));

  await controls(page, { permission: "prompt", grant: false });
  await reopenButton(page).click();
  await expect(page.locator(".banner")).toContainText("needs your permission");
  await controls(page, { grant: true });
  await page.getByRole("button", { name: "Allow saving" }).click();
  await expect(page.locator(".banner")).toHaveCount(0);
  await expect(title(page)).toHaveText("Changed outside");
});
