import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import { browserOf, needsChrome } from "./fakeFiles";

/** Print to a PDF the way Chrome's print dialog would lay it out; returns its page count. */
async function printToPdf(page: Page, path: string, format: "A4" | "Letter" = "A4") {
  // What printing from Chrome's own menu does: draw the beat sheet.
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.pdf({ path, format, preferCSSPageSize: true, printBackground: true });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  return (readFileSync(path, "latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
}

/**
 * Chrome's own print dialog can't be driven by a test (headless, it never
 * finishes), so it's replaced by a stand-in that counts the calls.
 */
async function stubPrint(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __prints: number };
    w.__prints = 0;
    window.print = () => void w.__prints++;
  });
}
const prints = (page: Page) => page.evaluate(() => (window as unknown as { __prints: number }).__prints);

test("Ctrl+P goes straight to Chrome's print preview with the beat sheet", async ({ app: page }) => {
  await stubPrint(page);
  await page.locator('[data-card-id="c1"]').click();
  await page.keyboard.press("Control+p");
  expect(await prints(page)).toBe(1);
  await expect(page.locator("#print-root .beat")).toHaveCount(12);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator(".card.selected")).toHaveCount(1);
});

test("the Cards tab's menu → Print beat sheet prints it", async ({ app: page }) => {
  await stubPrint(page);
  await page.getByRole("button", { name: "Cards menu" }).click();
  const item = page.getByRole("menuitem", { name: /^Print beat sheet/ });
  await expect(item).toHaveText("Print beat sheet…Ctrl+P");
  await item.click();
  expect(await prints(page)).toBe(1);
  await expect(page.locator("#print-root .print-beats")).toHaveCount(1);
});

test("with no scenes in the timeline, it says so instead of printing", async ({ app: page }) => {
  await stubPrint(page);
  await page.mouse.move(700, 150);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline .card")).toHaveCount(0);
  await page.keyboard.press("Control+p");
  expect(await prints(page)).toBe(0);
  await expect(page.locator(".banner")).toContainText("There's nothing to print yet");
});

test("Ctrl+P does nothing while the help sheet is open", async ({ app: page }) => {
  await stubPrint(page);
  await page.keyboard.press("?");
  await page.keyboard.press("Control+p");
  expect(await prints(page)).toBe(0);
});

test("beat sheet: the story on one page, section by section", async ({ app: page }) => {
  if (browserOf(page) === "chromium") {
    expect(await printToPdf(page, "test-results/beat-sheet.pdf")).toBe(1);
    expect(await printToPdf(page, "test-results/beat-sheet-letter.pdf", "Letter")).toBe(1);
  }
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#print-root .beat")).toHaveCount(12);
  await expect(page.locator("#print-root .beats-divider")).toHaveText(["Act I", "Act II", "Act III"]);
  await expect(page.locator("#print-root h1")).toHaveText("The Last Fare");
  // Scratch cards aren't part of the story.
  await expect(page.locator("#print-root")).not.toContainText("Flashback?");
});

test("a long beat sheet runs onto more pages, with margins on each", async ({ app: page }) => {
  needsChrome(page, "print to a PDF");
  // Copy all 12 scenes and paste them four times: 60 scenes.
  await page.locator('[data-card-id="c1"]').click();
  for (let n = 2; n <= 12; n++) await page.locator(`[data-card-id="c${n}"]`).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Control+v");
  await expect(page.locator(".timeline .card")).toHaveCount(60);
  expect(await printToPdf(page, "test-results/beat-sheet-long.pdf")).toBeGreaterThan(1);
});

test("a long web address in a card breaks where its line ends: the sheet's no wider than the page, so nothing's cut off", async ({ app: page }) => {
  await page.locator('[data-card-id="c2"]').dblclick();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`\nhttps://example.com/${"map".repeat(80)}`);
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  const [page1, sheet] = await page.evaluate(() => [".print-beats", ".beats"].map((s) => document.querySelector(s)!.getBoundingClientRect()));
  expect(sheet.right).toBeLessThan(page1.right);
});

test("the app itself never prints, and the printed copy is removed afterwards", async ({ app: page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".app")).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("#print-root > *")).toHaveCount(0);
  await expect(page.locator(".app")).toBeVisible();
});
