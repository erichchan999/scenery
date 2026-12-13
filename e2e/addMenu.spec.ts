import type { Page } from "@playwright/test";
import { test, expect, box, firstLines } from "./fixtures";

const menu = (page: Page) => page.locator(".add-menu");
const search = (page: Page) => page.getByRole("combobox", { name: "Search what to add" });
const scratchCards = (page: Page) => page.locator(".scratch .card");

/** Bottom right of the scratch area: empty in the sample board. */
async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 300, y: vp.y + vp.height - 140 };
}

test("Tab over the scratch area opens a menu at the pointer; Enter adds a card there to type into", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");

  await expect(menu(page)).toBeVisible();
  await expect(menu(page).locator(".menu-heading")).toHaveText("Add to the scratch area");
  await expect(search(page)).toBeFocused();
  await expect(page.getByRole("option")).toHaveText(["Card"]);
  const m = await box(page, ".add-menu");
  expect(m.x).toBeCloseTo(spot.x, 0);

  await page.keyboard.press("Enter");
  await expect(menu(page)).toHaveCount(0);
  await expect(scratchCards(page)).toHaveCount(6);
  await expect(page.locator(".card.editing textarea")).toBeFocused();
  await page.keyboard.type("INT. TAB - DAY");
  await page.keyboard.press("Escape");

  const created = page.locator(".scratch .card.selected");
  await expect(created.locator(".text")).toHaveText("INT. TAB - DAY");
  // Centred on where the pointer was, as a double-click there would.
  const b = (await created.boundingBox())!;
  expect(b.x + b.width / 2).toBeCloseTo(spot.x, 0);
  expect(b.y + b.height / 2).toBeCloseTo(spot.y, 0);
  // One undo step, as for any new card.
  await page.keyboard.press("Control+z");
  await expect(scratchCards(page)).toHaveCount(5);
});

test("Tab over the timeline adds a scene where the pointer is, found by another word for it", async ({ app: page }) => {
  // The gap between scenes 2 and 3.
  const c2 = await box(page, '[data-card-id="c2"]');
  const c3 = await box(page, '[data-card-id="c3"]');
  await page.mouse.move((c2.x + c2.width + c3.x) / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  await expect(menu(page).locator(".menu-heading")).toHaveText("Add to the timeline");

  await page.keyboard.type("scene");
  await expect(page.getByRole("option", { name: "Card" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await page.keyboard.type("INSERTED");
  await page.keyboard.press("Escape");
  expect((await firstLines(page))[2]).toBe("INSERTED");
  await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 13 }, (_, i) => String(i + 1)));
});

test("with nothing matching, Enter adds nothing; Esc closes the menu", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await page.keyboard.type("zzz");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(menu(page)).toContainText("Nothing called that yet");
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(scratchCards(page)).toHaveCount(5);
  await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
});

test("clicking Card adds it; pressing elsewhere closes the menu and adds nothing", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await page.getByRole("option", { name: "Card" }).click();
  await expect(scratchCards(page)).toHaveCount(6);
  await page.keyboard.type("Clicked");
  await page.keyboard.press("Escape");

  await page.mouse.move(spot.x - 250, spot.y);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toBeVisible();
  await page.mouse.click(spot.x - 250, spot.y - 40); // just above the menu
  await expect(menu(page)).toHaveCount(0);
  await expect(scratchCards(page)).toHaveCount(6);
});

test("near the window's edge the menu stays inside it", async ({ app: page }) => {
  const vp = await box(page, ".viewport");
  await page.mouse.move(vp.x + vp.width - 4, vp.y + vp.height - 4);
  await page.keyboard.press("Tab");
  const m = await box(page, ".add-menu");
  const size = page.viewportSize()!;
  expect(m.x + m.width).toBeLessThanOrEqual(size.width);
  expect(m.y + m.height).toBeLessThanOrEqual(size.height);
});

test("away from the board, or while typing, Tab does what it always does", async ({ app: page }) => {
  // Over the top bar: the focus moves on, no menu.
  await page.mouse.move(700, 15);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BUTTON");

  // Typing in a card with the pointer over the scratch area: no menu either.
  await page.locator('[data-card-id="c1"] .text').dblclick();
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
});

test("going from button to button with the keyboard, Tab keeps moving the focus over the board", async ({ app: page }) => {
  await page.mouse.move(700, 15);
  await page.keyboard.press("Tab"); // onto the first button, by keyboard
  const first = await page.evaluate(() => document.activeElement?.textContent);
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BUTTON");
  expect(await page.evaluate(() => document.activeElement?.textContent)).not.toBe(first);
});

test("Tab over the open File menu, which hangs over the timeline, doesn't add to the board", async ({ app: page }) => {
  await page.getByRole("button", { name: "File" }).click();
  const item = page.locator(".file-menu .menu button").first();
  const b = (await item.boundingBox())!;
  const timeline = await box(page, ".pane.timeline");
  expect(b.y + b.height / 2).toBeGreaterThan(timeline.y); // it really is over the timeline
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
});

test("the wheel closes the menu: the board would move under it", async ({ app: page }) => {
  const c2 = await box(page, '[data-card-id="c2"]');
  await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toBeVisible();
  await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height + 200);
  await page.mouse.wheel(0, 200);
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator(".timeline .card")).toHaveCount(12);
});

test("pressing the menu's heading leaves the search box focused, so Esc still closes it", async ({ app: page }) => {
  await page.locator('[data-card-id="s1"]').click();
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await menu(page).locator(".menu-heading").click();
  await expect(search(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator('[data-card-id="s1"]')).toHaveClass(/selected/);
});
