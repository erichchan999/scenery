// BUG-002: an emoji made of several characters (a skin tone, a flag, a
// family) is counted as wide as all of them, so a line with some in it ends
// sooner in print than it does on screen. Fails while the bug is there.

import { test, expect } from "@playwright/test";
import { SERVED } from "../../../e2e/fakeFiles";
import { editor } from "../../../e2e/fixtures";

// 21 characters, six emoji about two columns wide each, 25 more characters: under 60 columns, so one row.
const LINES = {
  "one-character emoji (a control: this passes)": `Her phone lights up: ${"😀".repeat(6)} from Len, and she smiles`,
  "skin tones": `Her phone lights up: ${"👍🏽".repeat(6)} from Len, and she smiles`,
};

for (const [name, text] of Object.entries(LINES)) {
  test(`a line ends in print where it does on screen: ${name}`, async ({ page }) => {
    await page.goto(SERVED);
    await page.getByRole("button", { name: "New project", exact: true }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.press("Alt+2"); // action
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.querySelector(".script-text")!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, text);
    await expect(editor(page)).toHaveText(text);
    await page.evaluate(() => document.fonts.ready);

    const onScreen = await editor(page).locator(".ln").evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(onScreen).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    expect(await page.locator("#print-root .script-page:not(.title-page) .row").allTextContents()).toEqual([text]);
  });
}
