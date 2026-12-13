import type { Page } from "@playwright/test";
import { test, expect, box, timelineEndSpot } from "./fixtures";

const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const timelineHeadings = (page: Page) => page.locator(".timeline .card .heading .text").allTextContents();
const editingCard = (page: Page) => page.locator(".card.editing");
const actLabels = (page: Page) => page.locator(".act-label");

/** Bottom right of the scratch area: empty in the sample board. */
async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 260, y: vp.y + vp.height - 120 };
}

test("after clicking a button, Enter edits the card selected with a box instead of pressing the button again", async ({ app: page }) => {
  const pct = page.locator(".scratch .zoom-controls .pct");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click(); // back where it was, Zoom out focused
  await expect(pct).toHaveText("100%");
  const s1 = await box(page, '[data-card-id="s1"]');
  await page.mouse.move(s1.x - 10, s1.y - 10);
  await page.mouse.down();
  await page.mouse.move(s1.x + 30, s1.y + 30, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".card.selected")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-card-id="s1"] textarea.heading')).toBeFocused();
  await expect(pct).toHaveText("100%");
});

test.describe("creating", () => {
  test("double-click the scratch area makes a card to type into", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await expect(editingCard(page).locator("textarea.heading")).toBeFocused();

    await page.keyboard.type("INT. BUS STATION - NIGHT");
    await page.keyboard.press("Enter");
    await expect(editingCard(page).locator("textarea.summary")).toBeFocused();
    await page.keyboard.type("Ama buys a ticket she can't use.");
    await page.keyboard.press("Escape");

    await expect(editingCard(page)).toHaveCount(0);
    const created = page.locator(".scratch .card.selected");
    await expect(created.locator(".heading")).toHaveText("INT. BUS STATION - NIGHT");
    await expect(created.locator(".summary")).toHaveText("Ama buys a ticket she can't use.");
    // Centred on where you double-clicked.
    const b = (await created.boundingBox())!;
    expect(b.x + b.width / 2).toBeCloseTo(spot.x, 0);
    expect(b.y + b.height / 2).toBeCloseTo(spot.y, 0);
  });

  test("a new card left empty disappears, leaving nothing to undo", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(page.locator(".scratch .card")).toHaveCount(5);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("double-click after the last scene adds a numbered scene at the end", async ({ app: page }) => {
    const spot = await timelineEndSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(editingCard(page).locator(".num")).toHaveText("13");
    await expect(editingCard(page).locator("textarea.heading")).toHaveAttribute("placeholder", "Heading");
    await expect(editingCard(page).locator("textarea.summary")).toHaveAttribute("placeholder", "Summary");
    await page.keyboard.type("EXT. CLIFF TOP - DAY");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    expect((await timelineHeadings(page)).at(-1)).toBe("EXT. CLIFF TOP - DAY");
  });

  test("double-click between two scenes inserts one there and renumbers", async ({ app: page }) => {
    // The gap between scenes 2 and 3.
    const c2 = await box(page, '[data-card-id="c2"]');
    const c3 = await box(page, '[data-card-id="c3"]');
    await page.mouse.dblclick((c2.x + c2.width + c3.x) / 2, c2.y + c2.height / 2);
    await page.keyboard.type("INSERTED");
    await page.keyboard.press("Escape");
    expect((await timelineHeadings(page))[2]).toBe("INSERTED");
    await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 13 }, (_, i) => String(i + 1)));
  });

  test("double-clicking a card or the timeline's header adds nothing", async ({ app: page }) => {
    await card(page, "c4").dblclick();
    await page.keyboard.press("Escape");
    await page.locator(".timeline .pane-label").dblclick();
    await expect(page.locator(".timeline .card")).toHaveCount(12);
  });
});

test.describe("editing", () => {
  test("click a selected card's text to edit; undo reverts the whole edit", async ({ app: page }) => {
    const heading = card(page, "c1").locator(".heading .text");
    await heading.click();
    await expect(card(page, "c1")).toHaveClass(/selected/);
    await expect(editingCard(page)).toHaveCount(0);

    await heading.click();
    const field = editingCard(page).locator("textarea.heading");
    await expect(field).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(" (rev)");
    await page.keyboard.press("Escape");
    await expect(card(page, "c1").locator(".heading .text")).toHaveText("INT. TAXI - NIGHT (rev)");

    await page.keyboard.press("Control+z");
    await expect(card(page, "c1").locator(".heading .text")).toHaveText("INT. TAXI - NIGHT");
    await page.keyboard.press("Control+y");
    await expect(card(page, "c1").locator(".heading .text")).toHaveText("INT. TAXI - NIGHT (rev)");
  });

  test("double-clicking the summary edits the summary at that spot", async ({ app: page }) => {
    await card(page, "c3").locator(".summary .text").dblclick();
    const field = editingCard(page).locator("textarea.summary");
    await expect(field).toBeFocused();
    const caret = await field.evaluate((el: HTMLTextAreaElement) => el.selectionStart);
    expect(caret).toBeGreaterThan(0);
    expect(caret).toBeLessThan("Destination: the coast. Cash up front. Far too much cash.".length);
  });

  test("Enter edits the selected card; Delete while typing only deletes text", async ({ app: page }) => {
    await card(page, "c1").click();
    await page.keyboard.press("Enter");
    await expect(editingCard(page).locator("textarea.heading")).toBeFocused();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await page.keyboard.press("Escape");
    await expect(card(page, "c1").locator(".heading .text")).toHaveText("INT. TAXI - NIGH");
  });

  test("clicking another card finishes the edit", async ({ app: page }) => {
    await card(page, "c1").locator(".heading .text").dblclick();
    await page.keyboard.press("End");
    await page.keyboard.type("!");
    await card(page, "c5").click();
    await expect(editingCard(page)).toHaveCount(0);
    await expect(card(page, "c1").locator(".heading .text")).toHaveText("INT. TAXI - NIGHT!");
    await expect(card(page, "c5")).toHaveClass(/selected/);
  });

  test("a growing card covers its neighbours instead of pushing them", async ({ app: page }) => {
    const before = await box(page, '[data-card-id="c5"]');
    await card(page, "c1").locator(".summary .text").dblclick();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\nMore.\nAnd more.\nAnd more still.\nAnd yet more.");
    const editingBox = await box(page, ".card.editing");
    expect(editingBox.height).toBeGreaterThan(130);
    const after = await box(page, '[data-card-id="c5"]');
    expect(after.y).toBe(before.y);
  });
});

test.describe("selection actions", () => {
  test("Delete removes selected cards; undo puts them back in place", async ({ app: page }) => {
    await card(page, "c2").click();
    await card(page, "c3").click({ modifiers: ["Shift"] });
    await expect(page.locator(".sel-count")).toHaveText("2 selected");
    const original = await timelineHeadings(page);

    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(10);
    await page.keyboard.press("Control+z");
    expect(await timelineHeadings(page)).toEqual(original);
    await page.keyboard.press("Control+y");
    await expect(page.locator(".timeline .card")).toHaveCount(10);
    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await expect(page.locator(".app")).toHaveAttribute("data-can-redo", "true");
  });

  test("shortcuts work on a non-Latin keyboard layout too, by the key's place; AltGr still types", async ({ app: page }) => {
    /** Press a key as a layout reports it; true if the app took it (prevented the browser's own). */
    const press = (key: string, code: string, altKey = false) =>
      page.evaluate(
        ([key, code, altKey]) => !window.dispatchEvent(new KeyboardEvent("keydown", { key, code, ctrlKey: true, altKey, cancelable: true })),
        [key, code, altKey] as const,
      );
    // Ctrl+Z on a Russian layout: the key says "я", its place is still Z.
    await card(page, "c2").click();
    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(11);
    await press("я", "KeyZ");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await press("н", "KeyY");
    await expect(page.locator(".timeline .card")).toHaveCount(11);
    // Ctrl+0 (fit) on AZERTY, where that key types "à".
    expect(await press("à", "Digit0")).toBe(true);
    // AltGr+S is Ctrl+Alt+S on Windows, and types "ś" on a Polish layout: not Ctrl+S.
    expect(await press("ś", "KeyS", true)).toBe(false);
    expect(await press("đ", "KeyD", true)).toBe(false);
  });

  test("colour swatches recolour the selection; undo restores", async ({ app: page }) => {
    await card(page, "c8").click();
    await expect(page.getByRole("button", { name: "No colour" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "blue", exact: true }).click();
    await expect(card(page, "c8")).toHaveAttribute("style", /--c: var\(--blue\)/);
    await expect(page.getByRole("button", { name: "blue", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Control+z");
    await expect(card(page, "c8")).not.toHaveAttribute("style", /--c/);
  });

  test("Ctrl+D duplicates next to the original and selects the copy", async ({ app: page }) => {
    await card(page, "c1").click();
    await page.keyboard.press("Control+d");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    const headings = await timelineHeadings(page);
    expect(headings[1]).toBe(headings[0]);
    await expect(page.locator(".timeline .card").nth(1)).toHaveClass(/selected/);

    const orig = await box(page, '[data-card-id="s1"]');
    await card(page, "s1").click();
    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    const copy = await box(page, ".scratch .card.selected");
    expect(copy.x - orig.x).toBeCloseTo(24, 0);
    expect(copy.y - orig.y).toBeCloseTo(24, 0);
  });

  test("Escape or clicking empty space clears the selection", async ({ app: page }) => {
    const selected = page.locator(".selected");
    await card(page, "c1").click();
    await expect(selected).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(selected).toHaveCount(0);

    await card(page, "c1").click();
    const spot = await emptyScratchSpot(page);
    await page.mouse.click(spot.x, spot.y);
    await expect(selected).toHaveCount(0);

    await card(page, "c1").click();
    const c1 = await box(page, '[data-card-id="c1"]');
    const tl = await box(page, ".timeline");
    await page.mouse.click(tl.x + tl.width - 40, c1.y + c1.height / 2);
    await expect(selected).toHaveCount(0);
  });
});

test.describe("sections (act breaks)", () => {
  test("add before the selected scene, rename, delete, undo", async ({ app: page }) => {
    await card(page, "c6").click();
    await page.getByRole("button", { name: "Add Section" }).click();
    const input = page.locator(".act-input");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("New section");
    await page.keyboard.type("Midpoint"); // replaces the selected "New section"
    await page.keyboard.press("Enter");
    await expect(actLabels(page)).toHaveText(["Act I", "Act II", "Midpoint", "Act III"]);
    // It sits right before scene 6.
    const next = page.locator('.act:has(.act-label:text-is("Midpoint")) + .slot .card');
    await expect(next).toHaveAttribute("data-card-id", "c6");

    await actLabels(page).filter({ hasText: "Act III" }).dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Finale");
    await page.keyboard.press("Enter");
    await expect(actLabels(page)).toHaveText(["Act I", "Act II", "Midpoint", "Finale"]);

    await actLabels(page).filter({ hasText: "Midpoint" }).click();
    await page.keyboard.press("Delete");
    await expect(actLabels(page)).toHaveText(["Act I", "Act II", "Finale"]);
    await page.keyboard.press("Control+z");
    await expect(actLabels(page)).toHaveText(["Act I", "Act II", "Midpoint", "Finale"]);
  });
});
