// BUG-009: after a card's dragged, the next click not made with the mouse is
// swallowed: a button pressed from the keyboard, and the app's own click on a
// link or file box, which is how a browser that can't write into files
// downloads a copy and opens one. Fails while the bug is there.

import { test, expect, box, emptyScratchSpot, fare } from "../../../e2e/fixtures";
import { SERVED } from "../../../e2e/fakeFiles";
import type { Page } from "@playwright/test";

/** The sample project open in a browser that can't write into files, as e2e/browser.spec.ts has it. */
async function openWithoutFiles(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["showOpenFilePicker", "showSaveFilePicker", "showDirectoryPicker"]) {
      delete (window as unknown as Record<string, unknown>)[name];
      delete (Window.prototype as unknown as Record<string, unknown>)[name];
    }
  });
  await page.goto(SERVED);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open project…" }).click();
  await (await chooser).setFiles({ name: "Fare.scenery", mimeType: "application/json", buffer: Buffer.from(fare()) });
  await expect(page.locator(".timeline .card")).toHaveCount(12);
}

/** Drag the first scene out into the scratch area. */
async function dragOut(page: Page) {
  const from = await box(page, '[data-card-id="c1"]');
  const to = await emptyScratchSpot(page);
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".scratch .card")).toHaveCount(6);
}

/** Select a scene instead: something else done with the mouse. */
const clickOne = (page: Page) => page.locator('[data-card-id="c1"]').click();

/** What Ctrl+S downloads; null if nothing. */
async function downloaded(page: Page) {
  const name = page.waitForEvent("download", { timeout: 3000 }).then((d) => d.suggestedFilename(), () => null);
  await page.keyboard.press("Control+s");
  return name;
}

test("a card clicked, Ctrl+S downloads a copy (a control: this passes)", async ({ page }) => {
  await openWithoutFiles(page);
  await clickOne(page);
  expect(await downloaded(page)).toBe("The Last Fare.scenery");
});

test("a card dragged, Ctrl+S downloads a copy", async ({ page }) => {
  await openWithoutFiles(page);
  await dragOut(page);
  await expect(page.getByRole("img", { name: "Not saved" })).toBeVisible();
  const name = await downloaded(page);
  const says = (await page.getByRole("img", { name: "Not saved" }).count()) ? "not saved" : "saved";
  expect({ name, says }).toEqual({ name: "The Last Fare.scenery", says: "saved" });
});

test("a card dragged, Ctrl+O asks for a file", async ({ page }) => {
  await openWithoutFiles(page);
  await dragOut(page);
  const asked = page.waitForEvent("filechooser", { timeout: 3000 }).then(() => true, () => false);
  await page.keyboard.press("Control+o");
  expect(await asked).toBe(true);
});

test("a card dragged, a button pressed from the keyboard does what it does (any browser)", async ({ app: page }) => {
  await dragOut(page);
  await page.getByRole("button", { name: "File", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "New project" })).toBeVisible();
});
