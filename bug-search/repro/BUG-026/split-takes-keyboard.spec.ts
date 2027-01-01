// BUG-026: with a comment (or a reply, or what Ctrl+F looks for) being
// written, Ctrl+\ puts the keyboard in the script, with the words commented
// on selected: what's typed next takes their place. All but the control fail
// while the bug is there.

import { test, expect, editor, line, lines, openScript } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const AT = 2;
const written = (page: Page) => page.locator(".writing[data-id=new] textarea").first();

/** Start a comment on the first words of a line of action, and half write it. That line's text. */
async function halfWrite(page: Page) {
  await openScript(page);
  await line(page, AT).click({ position: { x: 4, y: 6 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Control+Alt+m");
  await expect(written(page)).toBeFocused();
  await page.keyboard.type("Could this ");
  return (await lines(page))[AT][1];
}

/** Side by side, or back to one at a time: once that's drawn. */
async function arranged(page: Page, sides: number) {
  await expect(page.getByRole("tablist")).toHaveCount(sides);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

test("written straight through, a comment has all of it (a control: this passes)", async ({ app: page }) => {
  const was = await halfWrite(page);
  await page.keyboard.type("be snow?");
  await expect(written(page)).toHaveValue("Could this be snow?");
  expect((await lines(page))[AT][1]).toBe(was);
});

test("gone side by side with Ctrl+\\ half way, the rest goes in the comment, not in place of the script's words", async ({ app: page }) => {
  const was = await halfWrite(page);
  await page.keyboard.press("Control+\\");
  await arranged(page, 2);
  await page.keyboard.type("be snow?");
  expect.soft((await lines(page))[AT][1], "the script").toBe(was);
  expect(await written(page).inputValue(), "the comment").toBe("Could this be snow?");
});

test("...and back to one at a time", async ({ app: page }) => {
  await openScript(page);
  await page.keyboard.press("Control+\\");
  await arranged(page, 2);
  const was = await halfWrite(page);
  await page.keyboard.press("Control+\\");
  await arranged(page, 1);
  await page.keyboard.type("be snow?");
  expect.soft((await lines(page))[AT][1], "the script").toBe(was);
  expect(await written(page).inputValue(), "the comment").toBe("Could this be snow?");
});

test("...and with Ctrl+F's box: what's typed is what's looked for", async ({ app: page }) => {
  await openScript(page);
  const before = await editor(page).innerText();
  await page.keyboard.press("Control+f");
  await page.keyboard.type("ta");
  await page.keyboard.press("Control+\\");
  await arranged(page, 2);
  await page.keyboard.type("xi");
  expect.soft(await editor(page).innerText(), "the script").toBe(before);
  expect(await page.getByRole("searchbox", { name: "Find" }).inputValue(), "the box").toBe("taxi");
});
