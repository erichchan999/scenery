// BUG-003 (unverified: is it meant?): a new comment half written is gone for
// good if comments are hidden and shown again, or a half-written note if the
// draft is locked and unlocked. A look at the cards keeps it. The last two
// fail as the app is now.

import { test as base, expect, type Page } from "@playwright/test";
import { SERVED } from "../../../e2e/fakeFiles";
import { editor } from "../../../e2e/fixtures";

base.setTimeout(10_000);

const test = base.extend<{ script: Page }>({
  script: async ({ page }, use) => {
    await page.goto(SERVED);
    await page.getByRole("button", { name: "New project", exact: true }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type("INT. DINER - NIGHT");
    await use(page);
  },
});

const writing = (page: Page) => page.locator(".writing[data-id=new] textarea").first();
const menu = async (page: Page, button: string, item: string) => {
  await page.locator(`.script-toolbar ${button}`).click();
  await page.getByRole("menuitemcheckbox", { name: item }).click();
};

test("a comment half written is there after a look at the cards (a control: this passes)", async ({ script: page }) => {
  await page.keyboard.press("Control+Alt+m");
  await page.keyboard.type("Half written");
  await page.getByRole("tab", { name: "Cards" }).click();
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(writing(page)).toHaveValue("Half written");
});

test("...and after comments are hidden and shown again", async ({ script: page }) => {
  await page.keyboard.press("Control+Alt+m");
  await page.keyboard.type("Half written");
  await menu(page, ".margin-button:has(.for-comments)", "Show comments");
  await menu(page, ".margin-button:has(.for-comments)", "Show comments");
  await expect(writing(page)).toHaveValue("Half written", { timeout: 2000 });
});

test("a note half written is there after the draft is locked and unlocked", async ({ script: page }) => {
  await page.keyboard.press("Control+Alt+n");
  await page.keyboard.type("Half written");
  await expect(writing(page)).toHaveValue("Half written");
  await menu(page, ".draft-name", "Lock draft");
  await menu(page, ".draft-name", "Lock draft");
  await expect(writing(page)).toHaveValue("Half written", { timeout: 2000 });
});
