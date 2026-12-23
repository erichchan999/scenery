import type { Page } from "@playwright/test";
import { test, expect, answer, twice } from "./fixtures";

// The keyboard belongs to a dialog while it's open.

const editor = (page: Page) => page.locator(".script-text");
/** Whether what has the keyboard is in the open dialog. */
const inDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

async function openScript(page: Page) {
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(editor(page)).toBeFocused();
}
const fromDrafts = async (page: Page, item: string) => {
  await page.locator(".draft-name").click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
};

test("nothing typed with the help sheet open reaches the script behind it; closed, the caret is where it was", async ({ app: page }) => {
  await openScript(page);
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" here");
  const before = await editor(page).innerText();
  await page.getByRole("button", { name: "Writing the script: help" }).click();
  await page.keyboard.type("not here");
  await page.keyboard.press("Tab"); // in the script, it would make the line another element
  expect(await editor(page).innerText()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.type("!");
  expect(await editor(page).innerText()).toBe(`${before}!`);
});

test("nor does anything typed, cut or pasted with another of its dialogs open, or a button with the keyboard", async ({ app: page }) => {
  await openScript(page);
  await fromDrafts(page, "New draft"); // so there's one to delete
  await expect(page.locator(".script-toolbar .draft-label")).toHaveText("Draft 2");
  const line = editor(page).locator(".ln").nth(1);
  /** As the browser has it when Ctrl+X or Ctrl+V is pressed: Firefox (and Safari) send it to where the caret was last. */
  const clip = (type: "cut" | "paste") =>
    page.evaluate((type) => {
      const data = new DataTransfer();
      data.setData("text/plain", "PASTED");
      document.querySelector(".script-text")!.dispatchEvent(new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true }));
    }, type);
  const before = await editor(page).innerText();
  const nothingReachesIt = async () => {
    await page.keyboard.type("qz");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await clip("cut");
    await clip("paste");
    expect(await editor(page).innerText()).toBe(before);
  };
  for (const item of ["Export…", "Delete draft…"]) {
    await line.dblclick();
    await fromDrafts(page, item);
    const dialog = page.locator('[role="dialog"], [role="alertdialog"]');
    await expect(dialog).toHaveCount(1);
    await nothingReachesIt();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(editor(page)).toBeFocused();
  }
  await page.getByRole("button", { name: "Writing the script: help" }).focus();
  await nothingReachesIt();

  // It's still there to type in.
  await line.click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await expect(line).toHaveText(/!$/);
  await clip("paste");
  await expect(line).toHaveText(/!PASTED$/);
});

test("Esc for an input method (it takes back what's being composed) doesn't close the dialog, the find panel or the comment it's typed in", async ({ app: page }) => {
  const composingEsc = () =>
    page.evaluate(() => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 229, isComposing: true, bubbles: true, cancelable: true })));
  await openScript(page);
  await fromDrafts(page, "Title page…");
  const dialog = page.getByRole("dialog", { name: "Title page" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await composingEsc();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press("Control+f");
  const find = page.getByRole("searchbox", { name: "Find" });
  await expect(find).toBeFocused();
  await composingEsc();
  await expect(find).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(find).toHaveCount(0);

  await page.keyboard.press("Control+Alt+m");
  const writing = page.getByRole("article", { name: "New comment" });
  await expect(writing.getByRole("textbox", { name: "Comment" })).toBeFocused();
  await composingEsc();
  await expect(writing).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(writing).toHaveCount(0);
});

test("Tab goes round what's in a dialog, both ways, and Cancel gives the keyboard back to the script", async ({ app: page }) => {
  await openScript(page);
  await fromDrafts(page, "Title page…");
  const dialog = page.getByRole("dialog", { name: "Title page" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await inDialog(page)).toBe(true);
  }
  await dialog.getByRole("button", { name: "Close" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(editor(page)).toBeFocused();
});

test("deleting a draft asks first, the keyboard on Cancel: Enter, Esc and a press outside delete nothing", async ({ app: page }) => {
  await openScript(page);
  await fromDrafts(page, "New draft");
  const name = page.locator(".draft-label");
  await expect(name).toHaveText("Draft 2");
  await fromDrafts(page, "Delete draft…");
  const asked = page.getByRole("alertdialog", { name: "Delete “Draft 2”?" });
  await expect(asked.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(asked).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
  await fromDrafts(page, "Delete draft…");
  await expect(asked).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(asked).toHaveCount(0);
  await fromDrafts(page, "Delete draft…");
  await expect(asked).toBeVisible();
  await page.mouse.click(12, 400);
  await expect(asked).toHaveCount(0);
  await expect(name).toHaveText("Draft 2");
  await fromDrafts(page, "Delete draft…");
  await answer(page, "Delete “Draft 2”?", "This can't be undone.", "Delete draft");
  await expect(name).toHaveText("Draft 1");
});

test("the × closes a dialog; so does a press outside it; the caret is back where it was", async ({ app: page }) => {
  await openScript(page);
  await page.locator(".script-text .ln").nth(5).click();
  await page.keyboard.press("End");
  await fromDrafts(page, "Rename draft…");
  const dialog = page.getByRole("dialog", { name: "Rename draft" });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.type(" One.");
  await fromDrafts(page, "Rename draft…");
  await expect(dialog).toBeVisible();
  await page.mouse.click(12, 400);
  await expect(dialog).toHaveCount(0);
  await page.keyboard.type(" Two.");
  await expect(page.locator(".script-text .ln").nth(5)).toHaveText(/ One\. Two\.$/);
});

test("a double click on what opens a dialog leaves it open", async ({ app: page }) => {
  await openScript(page);
  const dialog = page.getByRole("dialog");
  await page.locator(".draft-name").click();
  for (const what of [page.getByRole("menuitem", { name: "Rename draft…" }), page.getByRole("button", { name: "Writing the script: help" })]) {
    await twice(page, what, () => expect(dialog).toBeVisible());
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});

test("a dialog fits a narrow window, its buttons in reach", async ({ app: page }) => {
  await openScript(page);
  await fromDrafts(page, "Title page…");
  await page.setViewportSize({ width: 520, height: 420 });
  const dialog = page.getByRole("dialog", { name: "Title page" });
  const frame = (await dialog.boundingBox())!;
  expect(frame.x).toBeGreaterThanOrEqual(0);
  expect(frame.x + frame.width).toBeLessThanOrEqual(520);
  await expect(dialog.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
});
