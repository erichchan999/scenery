import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { SERVED, test as servedTest } from "./fakeFiles";

const html = (page: Page) => page.locator("html");

async function pickTheme(page: Page, name: string) {
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitemradio", { name }).click();
  await page.keyboard.press("Escape");
}

test("the File menu switches theme, and this browser remembers it", async ({ app: page }) => {
  await page.getByRole("button", { name: "File" }).click();
  const group = page.getByRole("group", { name: "Theme" });
  await expect(group.getByRole("menuitemradio")).toHaveText([/Dark/, /Light/, /Sketch/]);
  await expect(group.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dark = await background();

  // The menu stays open, to try the next one.
  await group.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(group.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "false");
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  expect(await background()).not.toBe(dark);

  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
});

test("Sketch: cards drawn by hand and written in Virgil, which is built into the page", async ({ app: page }) => {
  await pickTheme(page, "Sketch");
  const look = await page.locator('.timeline [data-card-id="c1"]').evaluate(async (el) => {
    await document.fonts.ready;
    const style = getComputedStyle(el);
    return {
      font: style.fontFamily,
      // Loaded, not just asked for: the page's security policy has to let it in.
      loaded: [...document.fonts].some((f) => f.family.replace(/"/g, "") === "Virgil" && f.status === "loaded"),
      outline: getComputedStyle(el, "::after").borderImageSource,
      fill: getComputedStyle(el, "::before").backgroundColor,
      tilt: style.rotate,
    };
  });
  expect(look.font).toMatch(/^"?Virgil/);
  expect(look.loaded).toBe(true);
  expect(look.outline).toContain("data:image/svg+xml");
  expect(look.fill).toBe("rgb(255, 236, 153)"); // the sample's first scene is yellow: Sketch's pastel yellow
  expect(look.tilt).toBe("none"); // square to the page, not tilted
});

for (const name of ["Light", "Sketch"]) {
  test(`${name}: the sample's sluglines still show in full on every card`, async ({ app: page }) => {
    await pickTheme(page, name);
    await page.evaluate(() => document.fonts.ready);
    const clipped = await page.locator(".card .heading").evaluateAll((els) =>
      els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    );
    expect(clipped).toEqual([]);
  });
}

servedTest("the start screen has the themes too", async ({ served: page }) => {
  const picker = page.getByRole("radiogroup", { name: "Theme" });
  await expect(picker.getByRole("radio")).toHaveText(["Dark", "Light", "Sketch"]);
  await expect(picker.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await picker.getByRole("radio", { name: "Sketch" }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "sketch");
  await expect(picker.getByRole("radio", { name: "Sketch" })).toHaveAttribute("aria-checked", "true");
});

servedTest("a theme picked in one tab shows in the others", async ({ served: page, context }) => {
  const other = await context.newPage();
  await other.goto(SERVED);
  await expect(html(other)).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(html(other)).toHaveAttribute("data-theme", "light");
});

servedTest("a theme this version doesn't have falls back to Dark", async ({ served: page }) => {
  await page.evaluate(() => localStorage.setItem("scenery.theme", "neon"));
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
});
