// BUG-006: a comment on a note says the note's first words, cut short; cut in
// the middle of an emoji, it ends in a "�". Fails while the bug is there.

import { test, expect, openScript } from "../../../e2e/fixtures";

test("a comment on a note says the note's first words without half an emoji", async ({ app: page }) => {
  await openScript(page);
  await page.keyboard.press("Control+Alt+n");
  await expect(page.locator(".writing[data-id=new] textarea").first()).toBeFocused();
  await page.keyboard.insertText("The street where they first meet, in the rain 🌧🌧🌧 at night");
  await page.keyboard.press("Control+Enter");
  const note = page.locator(".side-margin > .note-card");
  await note.hover();
  await note.getByRole("button", { name: "More for this note" }).click();
  await page.getByRole("menuitem", { name: "Comment" }).click();
  const on = page.locator(".comment-on-note");
  await expect(on).toContainText("The street where they first meet");
  // As it's drawn: half an emoji is drawn as "�".
  expect(await on.evaluate((el) => (el.textContent ?? "").isWellFormed())).toBe(true);
});
