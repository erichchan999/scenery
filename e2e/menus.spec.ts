import { test, expect, twice } from "./fixtures";
import { savesToFiles } from "./fakeFiles";

// Every menu under a button is the one Menu (src/components/Menu.tsx).

test("opened with the keyboard, a menu has it: ↑ ↓ go through it and round, Esc gives it back to the button", async ({ app: page }) => {
  const file = page.getByRole("button", { name: "File", exact: true });
  const item = (name: string | RegExp) => page.getByRole("menuitem", { name });
  await file.focus();
  await page.keyboard.press("Enter");
  await expect(item("New project")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item(/^Open project/)).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowUp"); // from the first to the last that can be chosen
  await page.keyboard.press("ArrowDown"); // and round again
  await expect(item("New project")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(file).toBeFocused();
});

test("↓ on its button opens a menu too; Tab out of it closes it and goes on", async ({ app: page }) => {
  const menu = page.getByRole("menu", { name: "File" });
  await page.getByRole("button", { name: "File", exact: true }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "New project" })).toBeFocused();
  await page.keyboard.press("ArrowUp"); // round to the last
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".board-title")).toBeFocused();
});

test("a dialog opened from a menu with the keyboard gives it back to the menu's button", async ({ app: page }) => {
  await page.getByRole("tab", { name: "Script" }).click();
  const drafts = page.locator(".draft-name");
  await drafts.focus();
  await page.keyboard.press("Enter");
  const rename = page.getByRole("menuitem", { name: "Rename draft…" });
  await rename.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Rename draft" }).getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(drafts).toBeFocused();
});

test("opened with a click, a menu leaves the keyboard in the script; so does pressing an item that's off", async ({ app: page }) => {
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(page.locator(".script-text")).toBeFocused();
  await page.locator(".draft-name").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.locator(".script-text")).toBeFocused();
  await page.getByRole("menuitem", { name: "Compare drafts…" }).click({ force: true }); // there's only the one draft
  await expect(page.locator(".script-text")).toBeFocused();
});

test("double-clicked, a menu's item is chosen, and nothing's done to what was under the menu", async ({ app: page }) => {
  const cards = page.locator(".card");
  const all = await cards.count();
  for (const item of savesToFiles(page) ? [/^Save Ctrl/, /^Save As/] : [/^Download a copy/]) {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await twice(page, page.getByRole("menuitem", { name: item }), () => expect(page.getByRole("menu")).toHaveCount(0));
    await expect(cards).toHaveCount(all);
    await expect(cards.locator("textarea")).toHaveCount(0);
  }
  // Nor to a new project.
  await page.getByRole("button", { name: "File", exact: true }).click();
  await twice(page, page.getByRole("menuitem", { name: "New project" }), () => expect(page.locator(".board-title")).toHaveText("Untitled"));
  await expect(page.locator(".board-title")).toHaveText("Untitled");
  await expect(cards).toHaveCount(0);
});
