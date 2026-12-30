// BUG-013: with a project that has a file changed in two tabs, "Keep mine"
// isn't the end of it: the other tab's save to the file is then taken for
// another program's. Fails while the bug is there; the first test, a control
// (a project with no file), passes either way.

import type { BrowserContext, Page } from "@playwright/test";
import { SAMPLE_FILE, SERVED, expect, install, openSampleBoard, readFile, test } from "../../../e2e/fakeFiles";
import { addSceneAtEnd, reopenButton, status } from "../../../e2e/fixtures";

const banner = (page: Page) => page.locator(".banner");

/** The project open here changed in another tab, then here (without coming back to the page first, which would pick that up); then Keep mine. */
async function changeInBothAndKeepMine(page: Page, context: BrowserContext) {
  const other = await context.newPage();
  await other.addInitScript(install);
  await other.goto(SERVED);
  await reopenButton(other).click();
  await other.getByRole("tab", { name: "Cards" }).click();
  await addSceneAtEnd(other, "THEIRS");
  await expect(status(other)).toHaveAttribute("data-kept", "kept");
  await addSceneAtEnd(page, "MINE");
  await expect(banner(page)).toContainText("was changed in another tab");
  await banner(page).getByRole("button", { name: "Keep mine", exact: true }).click();
}

test("Keep mine, with no file, keeps it (a control: this passes)", async ({ served: page, context }) => {
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("tab", { name: "Cards" }).click();
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
  await changeInBothAndKeepMine(page, context);
  await expect(banner(page)).toHaveCount(0);
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
});

test("Keep mine, with a file, keeps it and saves it there", async ({ served: page, context }) => {
  await openSampleBoard(page);
  await changeInBothAndKeepMine(page, context);
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
  await page.waitForTimeout(1000);
  expect(await banner(page).allInnerTexts()).toEqual([]);
  expect(await readFile(page, SAMPLE_FILE)).toContain("MINE");
});
