import type { Page } from "@playwright/test";
import { test, expect, box, firstLines, timelineEndSpot } from "./fixtures";

const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const C1 = "INT. TAXI - NIGHT\nRuth drives the empty city, listening to her late husband's voice notes.";
const editingCard = (page: Page) => page.locator(".card.editing");
const actLabels = (page: Page) => page.locator(".divider-label");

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
  await expect(page.locator('[data-card-id="s1"] textarea.edit')).toBeFocused();
  await expect(pct).toHaveText("100%");
});

test("a colour, Duplicate or a zoom button clicked, Enter writes on the card selected instead of pressing the button again", async ({ app: page }) => {
  const bar = page.getByRole("toolbar", { name: "Selection" });
  for (const button of [bar.getByRole("button", { name: "blue" }), bar.getByRole("button", { name: "Duplicate" }), page.getByRole("button", { name: "Zoom the timeline in" })]) {
    await card(page, "c1").click();
    await button.click();
    await page.keyboard.press("Enter");
    await expect(editingCard(page).locator("textarea")).toBeFocused();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape"); // and nothing selected
  }
  await expect(page.locator(".timeline .card")).toHaveCount(13);
  await expect(page.locator(".cards-toolbar .pct")).toHaveText("125%");
});

test.describe("creating", () => {
  test("double-click the scratch area makes a card to type into; Enter starts a new line", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    const field = editingCard(page).locator("textarea.edit");
    await expect(field).toBeFocused();

    await page.keyboard.type("INT. BUS STATION - NIGHT");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ama buys a ticket she can't use.");
    await expect(field).toHaveValue("INT. BUS STATION - NIGHT\nAma buys a ticket she can't use.");
    await page.keyboard.press("Escape");

    await expect(editingCard(page)).toHaveCount(0);
    const created = page.locator(".scratch .card.selected");
    const text = created.locator(".text");
    expect(await text.textContent()).toBe("INT. BUS STATION - NIGHT\nAma buys a ticket she can't use.");
    // The line break shows: the second line starts at the left, below the first.
    const second = await text.evaluate((e) => {
      const t = e.firstChild as Text;
      const at = t.data.indexOf("\n") + 1;
      const r = document.createRange();
      r.setStart(t, at);
      r.setEnd(t, at + 1);
      const box = e.getBoundingClientRect();
      const ch = r.getBoundingClientRect();
      return { dx: ch.left - box.left, dy: ch.top - box.top, line: parseFloat(getComputedStyle(e).lineHeight) };
    });
    expect(second.dx).toBeCloseTo(0, 0);
    expect(second.dy).toBeGreaterThanOrEqual(second.line - 1);
    // Centred on where you double-clicked.
    const b = (await created.boundingBox())!;
    expect(b.x + b.width / 2).toBeCloseTo(spot.x, 0);
    expect(b.y + b.height / 2).toBeCloseTo(spot.y, 0);
  });

  test("a new card left empty stays, showing it's untitled; Ctrl+Z takes it away", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await expect(page.locator(".scratch .card.selected .placeholder")).toHaveText("Untitled");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".scratch .card")).toHaveCount(5);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("Ctrl+Z straight after making a card by mistake takes it away; once typed in, it undoes the typing", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await page.keyboard.press("Control+z");
    await expect(page.locator(".scratch .card")).toHaveCount(5);
    await expect(page.locator(".card textarea")).toHaveCount(0);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");

    // Typed into: Ctrl+Z is the text box's own.
    await page.mouse.dblclick(spot.x, spot.y);
    await page.keyboard.type("Idea");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".scratch .card")).toHaveCount(6);
    await expect(page.locator(".card textarea")).toBeFocused();
  });

  test("a card with nothing but spaces and blank lines on it shows as untitled", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await page.keyboard.type("  ");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(page.locator(".scratch .card.selected .placeholder")).toHaveText("Untitled");
  });

  test("double-click after the last scene adds a numbered scene at the end", async ({ app: page }) => {
    const spot = await timelineEndSpot(page);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(editingCard(page).locator(".num")).toHaveText("13");
    await expect(editingCard(page).locator("textarea")).toHaveCount(1);
    await expect(editingCard(page).locator("textarea.edit")).toHaveAttribute("placeholder", "Write something");
    await page.keyboard.type("EXT. CLIFF TOP - DAY");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    expect((await firstLines(page)).at(-1)).toBe("EXT. CLIFF TOP - DAY");
  });

  test("double-click between two scenes inserts one there and renumbers", async ({ app: page }) => {
    // The gap between scenes 2 and 3.
    const c2 = await box(page, '[data-card-id="c2"]');
    const c3 = await box(page, '[data-card-id="c3"]');
    await page.mouse.dblclick((c2.x + c2.width + c3.x) / 2, c2.y + c2.height / 2);
    await page.keyboard.type("INSERTED");
    await page.keyboard.press("Escape");
    expect((await firstLines(page))[2]).toBe("INSERTED");
    await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 13 }, (_, i) => String(i + 1)));
  });

  test("double-clicking a card or the timeline's header adds nothing", async ({ app: page }) => {
    await card(page, "c4").dblclick();
    await page.keyboard.press("Escape");
    await page.locator(".timeline .pane-label").dblclick();
    await expect(page.locator(".timeline .card")).toHaveCount(12);
  });

  test("double-clicking with Shift held, which draws a box round cards, adds nothing", async ({ app: page }) => {
    const n = await page.locator(".card").count();
    for (const spot of [await emptyScratchSpot(page), await timelineEndSpot(page)]) {
      await page.mouse.move(spot.x, spot.y);
      await page.keyboard.down("Shift");
      await page.mouse.dblclick(spot.x, spot.y);
      await page.keyboard.up("Shift");
      await expect(editingCard(page)).toHaveCount(0);
      await expect(page.locator(".card")).toHaveCount(n);
    }
  });
});

test.describe("editing", () => {
  test("click a selected card's text to edit; undo reverts the whole edit", async ({ app: page }) => {
    const text = card(page, "c1").locator(".text");
    await text.click();
    await expect(card(page, "c1")).toHaveClass(/selected/);
    await expect(editingCard(page)).toHaveCount(0);

    await text.click();
    const field = editingCard(page).locator("textarea.edit");
    await expect(field).toBeFocused();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" (rev)");
    await page.keyboard.press("Escape");
    await expect(text).toHaveText(`${C1} (rev)`);

    await page.keyboard.press("Control+z");
    await expect(text).toHaveText(C1);
    await page.keyboard.press("Control+y");
    await expect(text).toHaveText(`${C1} (rev)`);
  });

  test("double-clicking a card's text edits it at that spot, and the text stays put", async ({ app: page }) => {
    const text = card(page, "c3").locator(".text");
    const before = (await text.boundingBox())!;
    await text.dblclick();
    const field = editingCard(page).locator("textarea.edit");
    await expect(field).toBeFocused();
    const caret = await field.evaluate((el: HTMLTextAreaElement) => el.selectionStart);
    expect(caret).toBeGreaterThan("INT. TAXI - CONTINUOUS".length);
    expect(caret).toBeLessThan("INT. TAXI - CONTINUOUS\nDestination: the coast. Cash up front. Far too much cash.".length);
    const after = (await field.boundingBox())!;
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
  });

  test("Enter edits the selected card; Delete while typing only deletes text", async ({ app: page }) => {
    await card(page, "c1").click();
    await page.keyboard.press("Enter");
    await expect(editingCard(page).locator("textarea.edit")).toBeFocused();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await page.keyboard.press("Escape");
    await expect(card(page, "c1").locator(".text")).toHaveText(C1.slice(0, -1));

    // Ctrl+Enter is done with it too, as Cmd+Enter is on a Mac.
    for (const key of ["Control+Enter", "Meta+Enter"]) {
      await page.keyboard.press("Enter");
      await expect(editingCard(page)).toHaveCount(1);
      await page.keyboard.press(key);
      await expect(editingCard(page)).toHaveCount(0);
      await expect(card(page, "c1").locator(".text")).toHaveText(C1.slice(0, -1));
    }
  });

  test("clicking another card finishes the edit", async ({ app: page }) => {
    await card(page, "c1").locator(".text").dblclick();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("!");
    await card(page, "c5").click();
    await expect(editingCard(page)).toHaveCount(0);
    await expect(card(page, "c1").locator(".text")).toHaveText(`${C1}!`);
    await expect(card(page, "c5")).toHaveClass(/selected/);
  });

  test("a growing card covers its neighbours instead of pushing them", async ({ app: page }) => {
    const before = await box(page, '[data-card-id="c5"]');
    await card(page, "c1").locator(".text").dblclick();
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
    const original = await firstLines(page);

    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(10);
    await page.keyboard.press("Control+z");
    expect(await firstLines(page)).toEqual(original);
    await page.keyboard.press("Control+y");
    await expect(page.locator(".timeline .card")).toHaveCount(10);
    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await expect(page.locator(".app")).toHaveAttribute("data-can-redo", "true");
  });

  test("Backspace with nothing selected does nothing, where some browsers would go back a page", async ({ app: page }) => {
    await page.evaluate(() => window.addEventListener("keydown", (e) => (document.body.dataset.stopped = String(e.defaultPrevented))));
    await page.keyboard.press("Backspace");
    await expect(page.locator("body")).toHaveAttribute("data-stopped", "true");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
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

  test("a card whose colour's taken away looks like one that never had any", async ({ app: page }) => {
    const look = (id: string) =>
      card(page, id).evaluate((el) => {
        const { backgroundColor, borderTopColor, color } = getComputedStyle(el);
        return { backgroundColor, borderTopColor, color };
      });
    const plain = await look("c8");
    expect(await look("c1")).not.toEqual(plain);
    await card(page, "c1").click();
    await page.getByRole("button", { name: "No colour" }).click();
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 5);
    await expect.poll(() => look("c1")).toEqual(plain);
  });

  test("Ctrl+D duplicates next to the original and selects the copy", async ({ app: page }) => {
    await card(page, "c1").click();
    await page.keyboard.press("Control+d");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    const lines = await firstLines(page);
    expect(lines[1]).toBe(lines[0]);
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

test.describe("dividers", () => {
  test("add before the selected scene, rename, delete, undo", async ({ app: page }) => {
    await card(page, "c6").click();
    await page.getByRole("button", { name: "Add Divider" }).click();
    const input = page.locator(".divider-input");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("New divider");
    await page.keyboard.type("Midpoint"); // replaces the selected "New divider"
    await page.keyboard.press("Enter");
    await expect(actLabels(page)).toHaveText(["Act I", "Act II", "Midpoint", "Act III"]);
    // It sits right before scene 6.
    const next = page.locator('.divider:has(.divider-label:text-is("Midpoint")) + .slot .card');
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

  test("pointed at anywhere along its line, a divider has a pencil that renames it", async ({ app: page }) => {
    const act2 = page.locator('.divider:has(.divider-label:text-is("Act II"))');
    const pencil = act2.getByRole("button", { name: "Rename" });
    await expect(pencil).toHaveCSS("opacity", "0");
    await act2.hover({ position: { x: 900, y: 12 } });
    await expect(pencil).not.toHaveCSS("opacity", "0");
    await pencil.click();
    await expect(page.locator(".divider-input")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Midpoint");
    await page.keyboard.press("Enter");
    await expect(actLabels(page)).toHaveText(["Act I", "Midpoint", "Act III"]);
  });

  test("a section named with nothing but spaces shows as untitled, still there to click", async ({ app: page }) => {
    await page.locator('.divider-label:text-is("Act II")').dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("   ");
    await page.keyboard.press("Enter");
    await expect(actLabels(page)).toHaveText(["Act I", "Untitled divider", "Act III"]);
    await actLabels(page).filter({ hasText: "Untitled divider" }).click();
    await expect(page.locator(".divider.selected")).toHaveCount(1);
  });
});
