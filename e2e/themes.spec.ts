import type { Page } from "@playwright/test";
import { test, expect, cutFirstLines } from "./fixtures";
import { SERVED, test as servedTest } from "./fakeFiles";

const html = (page: Page) => page.locator("html");
const darkMode = (page: Page) => page.getByRole("switch", { name: "Dark mode" });

test("the top bar's switch turns night to day and back, and this browser remembers it", async ({ app: page }) => {
  await expect(darkMode(page)).toHaveAttribute("aria-checked", "true");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(darkMode(page)).toHaveAttribute("title", "Switch to light mode");
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dark = await background();

  await darkMode(page).click();
  await expect(darkMode(page)).toHaveAttribute("aria-checked", "false");
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(darkMode(page)).toHaveAttribute("title", "Switch to dark mode");
  expect(await background()).not.toBe(dark);
  // Clicked, it lets go of the keyboard: Enter goes back to the cards.
  await expect(darkMode(page)).not.toBeFocused();

  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(darkMode(page)).toHaveAttribute("aria-checked", "false");
});

test("the File menu has no themes any more", async ({ app: page }) => {
  await page.getByRole("button", { name: "File" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await expect(page.getByRole("menu")).not.toContainText("Theme");
});

test("Light: the sample's sluglines still show in full on every card", async ({ app: page }) => {
  await darkMode(page).click();
  await page.evaluate(() => document.fonts.ready);
  expect(await cutFirstLines(page)).toEqual([]);
});

servedTest("the start screen has the switch too, in its corner", async ({ served: page }) => {
  await expect(darkMode(page)).toHaveAttribute("aria-checked", "true");
  await darkMode(page).click();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  const sw = (await darkMode(page).boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(sw.x + sw.width).toBeGreaterThan(viewport.width - 40);
  expect(sw.y).toBeLessThan(40);
});

servedTest("a theme picked in one tab shows in the others", async ({ served: page, context }) => {
  const other = await context.newPage();
  await other.goto(SERVED);
  await expect(html(other)).toHaveAttribute("data-theme", "dark");
  await darkMode(page).click();
  await expect(html(other)).toHaveAttribute("data-theme", "light");
});

servedTest("a theme this version doesn't have falls back to Dark; Sketch, drawn on white, to Light", async ({ served: page }) => {
  await page.evaluate(() => localStorage.setItem("scenery.theme", "neon"));
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => localStorage.setItem("scenery.theme", "sketch"));
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
});
