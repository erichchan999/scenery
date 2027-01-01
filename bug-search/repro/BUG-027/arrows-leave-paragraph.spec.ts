// BUG-027: in a comment or note with something put in it (a song, say), ↑ in
// a paragraph of several rows goes to the text above the song from any of
// them, not up a row; and ↓ to the text below it. All but the control fail
// while the bug is there.

import { test, expect, openScript } from "../../../e2e/fixtures";
import type { Page } from "@playwright/test";

const PARAGRAPH = "The street where they first meet, in the rain, long after the last bus has gone and the shops have all put their shutters down for the night.";
const texts = (page: Page) => page.locator(".writing[data-id=new] textarea");

/** Which of the texts the caret's in, and which row of it (from 0), by how far down the words before it reach. */
const caretRow = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLTextAreaElement;
    const all = [...document.querySelectorAll(".writing[data-id=new] textarea")];
    const copy = document.createElement("div");
    const style = getComputedStyle(el);
    copy.style.cssText = `position: absolute; visibility: hidden; white-space: pre-wrap; overflow-wrap: anywhere; width: ${el.clientWidth}px; font: ${style.font}; line-height: ${style.lineHeight}`;
    const mark = document.createElement("span");
    mark.textContent = "|";
    copy.append(el.value.slice(0, el.selectionStart), mark, el.value.slice(el.selectionStart));
    document.body.append(copy);
    const row = Math.round(mark.offsetTop / parseFloat(style.lineHeight));
    copy.remove();
    return { text: all.indexOf(el), row };
  });

/** Write a comment: a paragraph; with a song after it, if `song`, and another paragraph. */
async function write(page: Page, song: boolean) {
  // Spotify's player isn't what's tested: a blank page in its place.
  await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "" }));
  await openScript(page);
  await page.keyboard.press("Control+Alt+m");
  await expect(texts(page)).toBeFocused();
  await page.keyboard.insertText(PARAGRAPH);
  if (!song) return;
  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  await expect(texts(page)).toHaveCount(2);
  await page.keyboard.insertText(PARAGRAPH);
}

test("with nothing put in, ↑ from the last row goes up a row (a control: this passes)", async ({ app: page }) => {
  await write(page, false);
  const { row } = await caretRow(page);
  expect(row).toBeGreaterThan(1);
  await page.keyboard.press("ArrowUp");
  expect(await caretRow(page)).toEqual({ text: 0, row: row - 1 });
});

test("below a song, ↑ from the last row goes up a row", async ({ app: page }) => {
  await write(page, true);
  const { row } = await caretRow(page);
  expect(row).toBeGreaterThan(1);
  await page.keyboard.press("ArrowUp");
  expect(await caretRow(page)).toEqual({ text: 1, row: row - 1 });
});

test("above a song, ↓ from the first row goes down a row", async ({ app: page }) => {
  await write(page, true);
  await texts(page).first().focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowDown");
  expect(await caretRow(page)).toEqual({ text: 0, row: 1 });
});
