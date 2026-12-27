// BUG-001: Ctrl+Z on one tab throws away what was done on the other tab since
// a version from outside (another browser tab, or the file) was loaded.
// Fails while the bug is there.

import { test, expect } from "@playwright/test";
import { SERVED } from "../../../e2e/fakeFiles";
import { addSceneAtEnd, editor, firstLines, openScript, reopenButton, status } from "../../../e2e/fixtures";

test("Ctrl+Z on the Cards tab leaves the script written since another tab's version came in", async ({ page, context }) => {
  // The project, open in one tab, on its cards.
  await page.goto(SERVED);
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByRole("tab", { name: "Cards" }).click();
  await addSceneAtEnd(page, "ONE");
  await expect(status(page)).toHaveAttribute("data-kept", "kept");

  // Open in another tab too, which adds a scene.
  const other = await context.newPage();
  await other.goto(SERVED);
  await reopenButton(other).click();
  await other.getByRole("tab", { name: "Cards" }).click();
  await addSceneAtEnd(other, "TWO");
  await expect(status(other)).toHaveAttribute("data-kept", "kept");
  await other.close();

  // Back to the first: it picks that up. Then some script is written there.
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => firstLines(page)).toEqual(["ONE", "TWO"]);
  await openScript(page);
  await page.keyboard.type("INT. DINER - NIGHT");
  await expect(editor(page)).toContainText("INT. DINER - NIGHT");

  // Ctrl+Z on the Cards tab is the cards' own.
  await page.getByRole("tab", { name: "Cards" }).click();
  await page.keyboard.press("Control+z");
  await expect.poll(() => firstLines(page)).toEqual(["ONE"]);
  await openScript(page);
  await expect(editor(page)).toContainText("INT. DINER - NIGHT");
});
