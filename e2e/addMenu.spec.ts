import type { Page } from "@playwright/test";
import { test, expect, box, firstLines, twice } from "./fixtures";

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
  await expect(search(page)).toBeFocused();
  // Just what can go here: dividers only go in the timeline.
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
  await expect(page.getByRole("option")).toHaveText(["Card", "Divider"]);

  await page.keyboard.type("scene");
  await expect(page.getByRole("option", { name: "Card" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await page.keyboard.type("INSERTED");
  await page.keyboard.press("Escape");
  expect((await firstLines(page))[2]).toBe("INSERTED");
  await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 13 }, (_, i) => String(i + 1)));
});

test("a double click on what to add adds one, open to write on, and does nothing to the card under the menu", async ({ app: page }) => {
  const c2 = await box(page, '[data-card-id="c2"]');
  const c3 = await box(page, '[data-card-id="c3"]');
  await page.mouse.move((c2.x + c2.width + c3.x) / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  await twice(page, page.getByRole("option", { name: "Card" }), () => expect(menu(page)).toHaveCount(0));
  await page.keyboard.type("INSERTED");
  await page.keyboard.press("Escape");
  await expect(page.locator(".timeline .card")).toHaveCount(13);
  expect((await firstLines(page))[2]).toBe("INSERTED");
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
  await page.emulateMedia({ reducedMotion: "no-preference" }); // it measures itself as it's still opening
  const vp = await box(page, ".viewport");
  await page.mouse.move(vp.x + vp.width - 4, vp.y + vp.height - 4);
  await page.keyboard.press("Tab");
  await page.locator(".add-menu").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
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

  // Over the timeline's header, and Add Divider in the bar above it, where a double-click adds nothing either.
  await page.locator("body").click({ position: { x: 700, y: 15 } }); // the focus off that button
  const head = await box(page, ".timeline .pane-head");
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  const addDivider = await box(page, ".cards-toolbar .toolbar-action");
  await page.mouse.move(addDivider.x + addDivider.width / 2, addDivider.y + addDivider.height / 2);
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);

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
  // An item of it that really is over the timeline.
  const timeline = await box(page, ".pane.timeline");
  const boxes = await page.locator(".file-menu .menu button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  const b = boxes.find((r) => r.y + r.height / 2 > timeline.y + 10)!;
  expect(b).toBeTruthy();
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

test("pressing the menu's own space leaves the search box focused, so Esc still closes it", async ({ app: page }) => {
  await page.locator('[data-card-id="s1"]').click();
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await page.keyboard.type("zzz");
  await menu(page).locator(".add-none").click();
  await expect(search(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator('[data-card-id="s1"]')).toHaveClass(/selected/);
});

test("Tab straight after Esc opens it again", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await expect(search(page)).toBeFocused();
  // The one key before the page has been painted since the other, as on a slow computer.
  await page.evaluate(async () => {
    const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    press("Escape");
    for (let i = 0; i < 100 && document.querySelector(".add-menu"); i++) await null;
    press("Tab");
  });
  await expect(search(page)).toBeFocused();
  await page.keyboard.type("c");
  await expect(page.getByRole("option")).toHaveText(["Card"]);
});

test("over the timeline, Divider adds one where the pointer is, its name ready to type", async ({ app: page }) => {
  // The gap between scenes 2 and 3.
  const c2 = await box(page, '[data-card-id="c2"]');
  const c3 = await box(page, '[data-card-id="c3"]');
  await page.mouse.move((c2.x + c2.width + c3.x) / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  await page.keyboard.type("act");
  await expect(page.getByRole("option")).toHaveText(["Divider"]);
  await page.keyboard.press("Enter");
  await expect(menu(page)).toHaveCount(0);
  await page.keyboard.type("The Chase");
  await page.keyboard.press("Enter");

  await expect(page.locator(".divider-label")).toHaveText(["Act I", "The Chase", "Act II", "Act III"]);
  // Right before scene 3, which now starts after the new divider.
  const next = page.locator('.divider:has(.divider-label:text-is("The Chase")) + .slot .card');
  await expect(next).toHaveAttribute("data-card-id", "c3");
  // Scene numbers carry on through the acts, unchanged.
  await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 12 }, (_, i) => String(i + 1)));
});

test("what's typed picks the best match first; a divider asked for over the scratch area says where it goes", async ({ app: page }) => {
  const c2 = await box(page, '[data-card-id="c2"]');
  await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  // "d" starts Divider's name; Card only has it somewhere in its name.
  await page.keyboard.type("d");
  await expect(page.getByRole("option")).toHaveText(["Divider", "Card"]);
  await expect(page.getByRole("option", { name: "Divider" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");

  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Tab");
  await page.keyboard.type("section");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(menu(page).locator(".add-none")).toHaveText("Divider only goes in the timeline");
});

test("Ctrl+Z straight after adding a divider (found as a section) takes it away", async ({ app: page }) => {
  const c2 = await box(page, '[data-card-id="c2"]');
  await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2);
  await page.keyboard.press("Tab");
  await page.keyboard.type("section");
  await page.keyboard.press("Enter");
  await expect(page.locator(".divider-input")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".divider-label")).toHaveText(["Act I", "Act II", "Act III"]);
  await expect(page.locator(".divider-input")).toHaveCount(0);
  await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
});
