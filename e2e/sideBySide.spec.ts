import type { Page } from "@playwright/test";
import { test, expect, box } from "./fixtures";
import { SAMPLE_FILE, controls, readBoard, readFile, writeFile } from "./fakeFiles";
import { sampleScript } from "../src/sample";

// Cards | Both | Script: the cards and the script side by side, each usable
// as if it had the window to itself. See SCOPE.md, "Tabs".

const tab = (page: Page, name: "Cards" | "Both" | "Script") => page.getByRole("tab", { name });
const side = (page: Page, which: "cards" | "script") => page.locator(`.side[data-side="${which}"]`);
const editor = (page: Page) => page.locator(".script-text");
const line = (page: Page, i: number) => page.locator(".script-text .ln").nth(i);
const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const types = (page: Page) => page.locator(".script-text .ln").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.type));
/** The cards' share of the width, as drawn. */
const cardsShare = async (page: Page) => (await box(page, `.side[data-side="cards"]`)).width / (await box(page, ".view")).width;

async function both(page: Page) {
  await tab(page, "Both").click();
  await expect(side(page, "cards")).toBeVisible();
  await expect(side(page, "script")).toBeVisible();
}

test("Both shows the cards and the script side by side; Ctrl+\\ toggles", async ({ app: page }) => {
  await both(page);
  await expect(tab(page, "Both")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".script-text .ln")).toHaveCount(sampleScript().length);
  // The cards were being worked in: they still are, and the script waits for a click.
  await expect(side(page, "cards")).toHaveAttribute("data-active", "true");
  await expect(editor(page)).not.toBeFocused();
  expect(await cardsShare(page)).toBeCloseTo(0.5, 1);

  await page.keyboard.press("Control+Backslash"); // back to the side being worked in, alone
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "script")).toHaveCount(0);
  await page.keyboard.press("Control+Backslash");
  await expect(tab(page, "Both")).toHaveAttribute("aria-selected", "true");

  await line(page, 1).click();
  await expect(side(page, "script")).toHaveAttribute("data-active", "true");
  await page.keyboard.press("Control+Backslash");
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "cards")).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
});

test("the page fits its half, and the toolbar says less", async ({ app: page }) => {
  await both(page);
  const zoom = page.locator(".script-toolbar .pct");
  await expect(zoom).not.toHaveText("100%");
  const scroller = await box(page, ".script-scroll");
  const sheet = await box(page, ".script-sheet");
  expect(sheet.width).toBeLessThanOrEqual(scroller.width);
  await expect(page.locator(".script-toolbar .elements button").first()).toHaveAccessibleName("Scene");
  await expect(page.locator(".script-toolbar .elements .short").nth(2)).toBeVisible(); // "Char."
  await expect(page.locator(".script-toolbar .elements .long").nth(2)).toBeHidden();

  // More room: it grows with it, but never past the zoom it had.
  await page.locator(".side-divider").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(zoom).toHaveText("100%");
  await expect(page.locator(".script-toolbar .elements .long").nth(2)).toBeVisible();
});

test("keys go to the side clicked last", async ({ app: page }) => {
  await both(page);
  await line(page, 1).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" X");
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT X");

  // A click on a card: the script lets go of the keyboard, and Delete deletes the card.
  await card(page, "c1").click();
  await expect(side(page, "cards")).toHaveAttribute("data-active", "true");
  await expect(editor(page)).not.toBeFocused();
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline .card")).toHaveCount(11);
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT X");

  // Each side's Ctrl+Z takes back its own.
  await line(page, 3).click();
  await page.keyboard.press("Control+z");
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
  await expect(page.locator(".timeline .card")).toHaveCount(11);
  await page.locator(".pane.scratch").click({ position: { x: 300, y: 60 } });
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
});

test("the divider shares out the width, and hides a side dragged to the edge", async ({ app: page }) => {
  await both(page);
  const view = await box(page, ".view");
  const bar = await box(page, ".side-divider");
  const y = bar.y + bar.height / 2;
  await page.mouse.move(bar.x + bar.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * 0.35, y, { steps: 4 });
  await page.mouse.up();
  expect(await cardsShare(page)).toBeCloseTo(0.35, 1);

  await page.locator(".side-divider").dblclick();
  expect(await cardsShare(page)).toBeCloseTo(0.5, 1);

  await page.locator(".side-divider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".side-divider")).toHaveAttribute("aria-valuenow", "55");

  // Right up to the right edge: the script would go, and letting go there shows the cards alone.
  const from = await box(page, ".side-divider");
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width - 10, y, { steps: 4 });
  await expect(side(page, "script")).toHaveAttribute("data-hiding", "Let go to hide the script");
  await page.mouse.up();
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "script")).toHaveCount(0);

  // Both again: as it was before the drag.
  await both(page);
  expect(await cardsShare(page)).toBeCloseTo(0.55, 1);
});

test("Both, and how the width is shared, are saved with the project and kept for new ones", async ({ app: page }) => {
  await both(page);
  await page.locator(".side-divider").focus();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).view).toMatchObject({ tab: "cards", layout: "both", sideSplit: 0.45 });

  // Opened again, it's as it was left.
  const saved = await readFile(page, SAMPLE_FILE);
  await tab(page, "Cards").click();
  await writeFile(page, "Both.scenery", saved);
  await controls(page, { open: "Both.scenery" });
  await page.keyboard.press("Control+o");
  await expect(page.locator(".file-status")).toHaveText("Both.scenery");
  await expect(tab(page, "Both")).toHaveAttribute("aria-selected", "true");
  expect(await cardsShare(page)).toBeCloseTo(0.45, 1);

  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  await page.keyboard.press("Enter"); // keep the name it's given
  await expect(tab(page, "Both")).toHaveAttribute("aria-selected", "true");
});

test("Ctrl+1 … Ctrl+7 make the line an element, from the script or its toolbar", async ({ app: page }) => {
  await tab(page, "Script").click();
  await line(page, 2).click();
  await page.keyboard.press("Control+3");
  expect((await types(page))[2]).toBe("character");
  await page.keyboard.press("Control+1");
  expect((await types(page))[2]).toBe("scene");
  await page.keyboard.press("Alt+2"); // as before
  expect((await types(page))[2]).toBe("action");
  await expect(page.locator(".script-toolbar .elements button").nth(3)).toHaveAttribute("title", "Parenthetical (Ctrl+4)");

  // The keyboard on a toolbar button: the line the caret was on.
  await page.locator(".script-toolbar .elements button").first().focus();
  await page.keyboard.press("Control+5");
  expect((await types(page))[2]).toBe("dialogue");
});
