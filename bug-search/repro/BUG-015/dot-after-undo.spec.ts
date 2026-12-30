// BUG-015: a change taken back with Ctrl+Z still counts as one the file
// doesn't have. Fails while the bug is there; the first test, a control,
// passes either way.

import type { Page } from "@playwright/test";
import { SAMPLE_FILE, readFile } from "../../../e2e/fakeFiles";
import { addSceneAtEnd, autoSave, expect, status, test } from "../../../e2e/fixtures";

const dot = (page: Page) => page.getByRole("img", { name: "Not saved" });
const revert = async (page: Page) => {
  await page.getByRole("button", { name: "File", exact: true }).click();
  return page.getByRole("menuitem", { name: "Revert to saved" });
};

test.beforeEach(async ({ app: page }) => {
  await autoSave(page).click(); // off: changes wait for Ctrl+S, with a dot
  await expect(dot(page)).toHaveCount(0);
});

test("a scene added, the file doesn't have it: the dot, and Revert to saved (a control: this passes)", async ({ app: page }) => {
  await addSceneAtEnd(page, "NEW");
  await expect(dot(page)).toBeVisible();
  await expect(await revert(page)).toBeEnabled();
});

test("...and taken back with Ctrl+Z, there's nothing the file doesn't have: no dot, and nothing to revert", async ({ app: page }) => {
  const saved = JSON.parse(await readFile(page, SAMPLE_FILE)).cards;
  await addSceneAtEnd(page, "NEW");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline .card")).toHaveCount(Object.keys(saved).length - 5);
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
  await expect.soft(dot(page)).toHaveCount(0);
  await expect(await revert(page)).toBeDisabled();
});

test("...and saved, taken back and done again: the same", async ({ app: page }) => {
  await addSceneAtEnd(page, "NEW");
  await page.keyboard.press("Control+s");
  await expect(dot(page)).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(dot(page)).toBeVisible();
  await page.keyboard.press("Control+y");
  await expect(dot(page)).toHaveCount(0);
});
