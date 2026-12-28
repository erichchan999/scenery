// BUG-004: two drafts imported from a project file, some script written in
// the second, then Ctrl+Z on the first: both go, and what was written with
// them; Ctrl+Y brings the drafts back without it. Fails while the bug is there.

import { test, expect, editor, openScript } from "../../../e2e/fixtures";
import { SAMPLE_FILE, controls, readBoard, writeFile } from "../../../e2e/fakeFiles";
import { DEFAULT_VIEW, serialize } from "../../../src/fileFormat";
import { sampleBoard } from "../../../src/sample";
import type { Draft } from "../../../src/model";

test("Ctrl+Z on one imported draft, then Ctrl+Y, leaves what was written in the other", async ({ app: page }) => {
  const b = sampleBoard();
  const drafts: Draft[] = ["One", "Two"].map((name, i) => ({ ...b.drafts[0], id: `x${i}`, name }));
  await writeFile(page, "Len.scenery", serialize({ ...b, drafts }, DEFAULT_VIEW));
  await controls(page, { open: "Len.scenery" });
  await openScript(page);
  const draft = page.locator(".script-toolbar .draft-label");
  await page.locator(".draft-name").click();
  await page.getByRole("menuitem", { name: "Import new draft…" }).click();
  await page.getByRole("button", { name: "Import 2 drafts" }).click();
  await expect(draft).toHaveText("One");

  // Some script written in the second, and saved.
  await page.getByRole("button", { name: "Next draft" }).click();
  await expect(draft).toHaveText("Two");
  await editor(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Written since.");
  const saved = async () => JSON.stringify((await readBoard(page, SAMPLE_FILE)).drafts);
  await expect.poll(saved).toContain("Written since.");

  // Back on the first: Ctrl+Z, and Ctrl+Y.
  await page.getByRole("button", { name: "Previous draft" }).click();
  await expect(draft).toHaveText("One");
  await editor(page).focus();
  await page.keyboard.press("Control+z");
  await expect(draft).toHaveText("Draft 1");
  await page.keyboard.press("Control+y");
  await expect(draft).toHaveText("One");
  await page.getByRole("button", { name: "Next draft" }).click();
  await expect(draft).toHaveText("Two");
  await expect(editor(page)).toContainText("Written since.", { timeout: 2000 });
});
