import type { Page } from "@playwright/test";
import { test, expect, box } from "./fixtures";

const tooltip = (page: Page) => page.getByRole("tooltip");

test("resting on a button says what it's for, with its keys; its title is back when the pointer goes", async ({ app: page }) => {
  await page.locator('[data-card-id="c1"]').click();
  const duplicate = page.getByRole("button", { name: "Duplicate" });
  await duplicate.hover();
  await expect(tooltip(page)).toContainText("Duplicate");
  await expect(tooltip(page).locator("kbd")).toHaveText(["Ctrl", "D"]);
  // Under the button, and only the one: the browser's own has nothing to show meanwhile.
  const button = await box(page, ".selbar .bar-btn");
  const tip = await box(page, ".tooltip");
  expect(tip.y).toBeGreaterThan(button.y + button.height);
  await expect(duplicate).not.toHaveAttribute("title");

  await page.mouse.move(700, 700);
  await expect(tooltip(page)).toHaveCount(0);
  await expect(duplicate).toHaveAttribute("title", "Duplicate (Ctrl+D)");
});

test("pressing the button puts its tooltip away", async ({ app: page }) => {
  const zoomIn = page.getByRole("button", { name: "Zoom the timeline in" });
  await zoomIn.hover();
  await expect(tooltip(page)).toBeVisible();
  await zoomIn.click();
  await expect(tooltip(page)).toHaveCount(0);
});

test("in a menu it goes beside, clear of the other lines", async ({ app: page }) => {
  await page.getByRole("tab", { name: "Script" }).click();
  await page.locator(".draft-name").click();
  await page.getByRole("menuitem", { name: "New draft", exact: true }).hover();
  await expect(tooltip(page)).toBeVisible();
  const menu = await box(page, ".draft-menu");
  const tip = await box(page, ".tooltip");
  expect(tip.x).toBeGreaterThanOrEqual(menu.x + menu.width);
});

test("a card says all that's on it only when some of it's cut off", async ({ app: page }) => {
  const text = page.locator('[data-card-id="s1"] .text');
  await text.hover();
  await page.waitForTimeout(1300);
  await expect(tooltip(page)).toHaveCount(0);

  await text.dblclick();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(` ${"One line after another, on and on. ".repeat(12)}(Enter Ruth)`);
  await page.keyboard.press("Escape");
  await page.mouse.move(5, 5);
  await text.hover();
  await expect(tooltip(page)).toContainText("on and on. (Enter Ruth)");
  await expect(tooltip(page).locator("kbd")).toHaveCount(0); // what's written there, not a key to press
});

test("a divider's name too long for its line is cut off there, and said in full when it's pointed at", async ({ app: page }) => {
  const label = page.locator(".divider-label").first();
  const { height } = (await label.boundingBox())!;
  await label.hover();
  await page.waitForTimeout(1300);
  await expect(tooltip(page)).toHaveCount(0);

  await label.dblclick();
  await page.keyboard.press("Control+a");
  await page.keyboard.type(`Act one, ${"in which nothing goes to plan and nobody says so, ".repeat(6)}THE END`);
  await page.keyboard.press("Enter");
  const long = (await label.boundingBox())!;
  const pane = await box(page, ".pane.timeline");
  expect(long.height).toBe(height);
  expect(long.x + long.width).toBeLessThan(pane.x + pane.width);
  await page.mouse.move(5, 5);
  await label.hover();
  await expect(tooltip(page)).toContainText("THE END");
});
