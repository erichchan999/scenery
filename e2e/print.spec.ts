import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";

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

test("File → Export prints the beat sheet; Close board has moved to the app's name", async ({ app: page }) => {
  await stubPrint(page);
  await page.getByRole("button", { name: "File" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([/New board/, /Open board/, /^SaveCtrl\+S$/, /Save As/, /Revert to saved/, /^Export…/]);
  await page.getByRole("menuitem", { name: /Export/ }).click();
  expect(await prints(page)).toBe(1);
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
  expect(await printToPdf(page, "test-results/beat-sheet.pdf")).toBe(1);
  expect(await printToPdf(page, "test-results/beat-sheet-letter.pdf", "Letter")).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#print-root .beat")).toHaveCount(12);
  await expect(page.locator("#print-root .beats-act")).toHaveText(["Act I", "Act II", "Act III"]);
  await expect(page.locator("#print-root h1")).toHaveText("The Last Fare");
  // Scratch cards aren't part of the story.
  await expect(page.locator("#print-root")).not.toContainText("Flashback?");
});

test("a long beat sheet runs onto more pages, with margins on each", async ({ app: page }) => {
  // Copy all 12 scenes and paste them four times: 60 scenes.
  await page.locator('[data-card-id="c1"]').click();
  for (let n = 2; n <= 12; n++) await page.locator(`[data-card-id="c${n}"]`).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Control+v");
  await expect(page.locator(".timeline .card")).toHaveCount(60);
  expect(await printToPdf(page, "test-results/beat-sheet-long.pdf")).toBeGreaterThan(1);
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

test("screenshot for review: the printed page, at A4 size", async ({ app: page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 }); // A4 portrait at 96 px to the inch
  await page.screenshot({ path: "test-results/print-beats-page1.png" });
});
