// BUG-029: with a comment (or what Ctrl+F looks for) being written, closing
// Compare drafts puts the keyboard in the script, with the words commented on
// selected: what's typed next takes their place. All but the control fail
// while the bug is there.

import { test, expect, editor, line, lines, openScript } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const AT = 2;
const written = (page: Page) => page.locator(".writing[data-id=new] textarea").first();

/** From the drafts menu: something in it. */
async function choose(page: Page, draft: string, item: string) {
  await page.getByRole("button", { name: draft, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** A project with two drafts, its script showing. */
async function twoDrafts(page: Page) {
  await openScript(page);
  await choose(page, "Draft 1", "New draft");
  await expect(page.getByRole("button", { name: "Draft 2", exact: true })).toBeVisible();
}

/** Start a comment on the first words of a line of action, and half write it. That line's text. */
async function halfWrite(page: Page) {
  await line(page, AT).click({ position: { x: 4, y: 6 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Control+Alt+m");
  await expect(written(page)).toBeFocused();
  await page.keyboard.type("Could this ");
  return (await lines(page))[AT][1];
}

/** A dialog opened from the drafts menu, and closed with Esc. */
async function lookAt(page: Page, item: string, dialog: string) {
  await choose(page, "Draft 2", item);
  await expect(page.getByRole("dialog", { name: dialog })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

for (const [item, dialog, control] of [
  ["Title page…", "Title page", " (a control: this passes)"],
  ["Compare drafts…", "Compare drafts", ""],
])
  test(`after a look at ${dialog} half way, the rest goes in the comment${control}`, async ({ app: page }) => {
    await twoDrafts(page);
    const was = await halfWrite(page);
    await lookAt(page, item, dialog);
    await page.keyboard.type("be snow?");
    expect.soft((await lines(page))[AT][1], "the script").toBe(was);
    expect(await written(page).inputValue(), "the comment").toBe("Could this be snow?");
  });

test("...and with Ctrl+F's box: what's typed is what's looked for", async ({ app: page }) => {
  await twoDrafts(page);
  const before = await editor(page).innerText();
  await page.keyboard.press("Control+f");
  await page.keyboard.type("ta");
  await lookAt(page, "Compare drafts…", "Compare drafts");
  await page.keyboard.type("xi");
  expect.soft(await editor(page).innerText(), "the script").toBe(before);
  expect(await page.getByRole("searchbox", { name: "Find" }).inputValue(), "the box").toBe("taxi");
});
