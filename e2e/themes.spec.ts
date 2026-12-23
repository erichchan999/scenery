import type { Page } from "@playwright/test";
import { test, expect, cutFirstLines } from "./fixtures";
import { SERVED, savesToFiles, test as servedTest } from "./fakeFiles";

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

test("in one of Windows' contrast themes, what's on is in the theme's own colours, and a card's colour still shows", async ({ app: page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const background = (selector: string, part?: string) => page.locator(selector).first().evaluate((e, p) => getComputedStyle(e, p).backgroundColor, part);
  const chosen = await page.evaluate(() => {
    const e = document.body.appendChild(document.createElement("i"));
    e.style.cssText = "forced-color-adjust: none; background: Highlight";
    const { backgroundColor } = getComputedStyle(e);
    e.remove();
    return backgroundColor;
  });
  const [on, off] = ['.tabbar [aria-selected="true"]', '.tabbar [aria-selected="false"]'];
  await expect.poll(() => background(on)).toBe(chosen);
  expect(await background(off)).not.toBe(chosen);
  if (savesToFiles(page)) expect(await background('.autosave[aria-checked="true"] .switch')).toBe(chosen);
  expect(await background(".theme-knob")).toBe(chosen);
  await page.locator(".file-menu-button").focus();
  await page.keyboard.press("ArrowDown"); // opens it, on its first item
  await expect.poll(() => background(".menu button:focus-visible")).toBe(chosen);
  await page.keyboard.press("Escape");
  const card = page.locator(".card[style]").first();
  const own = await card.evaluate((e) => {
    const probe = e.appendChild(document.createElement("i"));
    probe.style.cssText = "forced-color-adjust: none; background: var(--c)";
    const { backgroundColor } = getComputedStyle(probe);
    probe.remove();
    return backgroundColor;
  });
  expect(await background(".card[style]", "::before")).toBe(own);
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

servedTest("an installed app's title bar carries on what's under it: the sky on the start screen, else the top bar", async ({ served: page }) => {
  const titleBar = () => page.locator('meta[name="theme-color"]').getAttribute("content");
  const colour = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  expect(await titleBar()).toBe(await colour("--sky-top"));
  await page.getByRole("button", { name: "New project" }).click();
  await expect.poll(titleBar).toBe(await colour("--chrome"));
  await darkMode(page).click();
  await expect.poll(titleBar).toBe(await colour("--chrome"));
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

servedTest("a page in Light is light from the first thing drawn: it doesn't open dark and turn", async ({ served: page }) => {
  await page.evaluate(() => localStorage.setItem("scenery.theme", "light"));
  // The theme as the page's body comes in, before the app starts.
  await page.addInitScript(() => {
    new MutationObserver((_, watching) => {
      if (!document.body) return;
      (window as unknown as { __first?: string }).__first = document.documentElement.dataset.theme;
      watching.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { __first?: string }).__first)).toBe("light");
});
