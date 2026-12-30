// BUG-012: the start screen's list isn't read again on coming back to it from
// another browser tab, so it can say a project has nothing unsaved when it has.
// Fails while the bug is there; the first test, a control, passes either way.

import type { BrowserContext, Page } from "@playwright/test";
import { SERVED, expect, install, openSampleBoard, test } from "../../../e2e/fakeFiles";
import { addSceneAtEnd, autoSave, boardNames, reopenButton, status } from "../../../e2e/fixtures";

const closeProject = (page: Page) => page.getByRole("button", { name: "Scenery", exact: true }).click();
/** What's asked on taking the last project opened off the list. */
async function asked(page: Page) {
  await page.getByRole("button", { name: "Remove The Last Fare.scenery from this list" }).click();
  return page.getByRole("alertdialog");
}

/** One tab on the start screen, with a project all saved to its file; in another, a scene is added to it that isn't (Auto save's off). */
async function changedElsewhere(page: Page, context: BrowserContext) {
  await openSampleBoard(page);
  await autoSave(page).click();
  await closeProject(page);
  await expect(reopenButton(page)).toBeVisible();
  const other = await context.newPage();
  await other.addInitScript(install);
  await other.goto(SERVED);
  await reopenButton(other).click();
  await addSceneAtEnd(other, "NOT IN THE FILE");
  await expect(status(other)).toHaveAttribute("data-kept", "kept");
  await expect(status(other)).toHaveAttribute("data-state", "pending");
  await closeProject(other);
  await expect(reopenButton(other)).toBeVisible();
  return other;
}
async function backTo(page: Page) {
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(500);
}

test("the tab it was changed in says its changes would be lost (a control: this passes)", async ({ served: page, context }) => {
  const other = await changedElsewhere(page, context);
  await expect(await asked(other)).toContainText("changes not saved to it will be lost");
});

test("so does the start screen left open in another", async ({ served: page, context }) => {
  await changedElsewhere(page, context);
  await backTo(page);
  await expect(await asked(page)).toContainText("changes not saved to it will be lost");
});

test("a project made in another tab is in the list on coming back to it", async ({ served: page, context }) => {
  const other = await changedElsewhere(page, context);
  await other.getByRole("button", { name: "New project" }).click();
  await expect(status(other)).toHaveAttribute("data-kept", "kept");
  await backTo(page);
  await expect(boardNames(page)).toHaveCount(2);
});
