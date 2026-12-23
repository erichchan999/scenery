import type { Page } from "@playwright/test";
import { test, expect, box } from "./fixtures";
import { test as servedTest, openSampleBoard } from "./fakeFiles";

const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const selectedIds = (page: Page) =>
  page.locator(".card.selected").evaluateAll((els) => els.map((e) => e.getAttribute("data-card-id")).sort());

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

test.describe("selecting with a box in the scratch area", () => {
  test("left-drag on empty space selects the cards it touches, instead of what was selected", async ({ app: page }) => {
    await card(page, "c1").click();
    const s1 = await box(page, '[data-card-id="s1"]');
    const s2 = await box(page, '[data-card-id="s2"]');
    const before = await box(page, '[data-card-id="s4"]');

    await page.mouse.move(s1.x - 15, s1.y - 15);
    await page.mouse.down();
    await page.mouse.move(s2.x + 20, s2.y + 20, { steps: 6 });
    await expect(page.locator(".marquee")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(".marquee")).toHaveCount(0);
    expect(await selectedIds(page)).toEqual(["s1", "s2"]);
    // The view didn't move.
    expect(await box(page, '[data-card-id="s4"]')).toEqual(before);
  });

  test("Shift+drag adds to the selection", async ({ app: page }) => {
    const s1 = await box(page, '[data-card-id="s1"]');
    await drag(page, { x: s1.x - 10, y: s1.y - 10 }, { x: s1.x + 30, y: s1.y + 30 });
    const s4 = await box(page, '[data-card-id="s4"]');
    await page.keyboard.down("Shift");
    await drag(page, { x: s4.x - 10, y: s4.y + 90 }, { x: s4.x + 30, y: s4.y + 50 });
    await page.keyboard.up("Shift");
    expect(await selectedIds(page)).toEqual(["s1", "s4"]);
  });

  test("a plain click on empty space clears the selection without drawing a box", async ({ app: page }) => {
    await card(page, "s1").click();
    const vp = await box(page, ".viewport");
    await page.mouse.move(vp.x + vp.width - 200, vp.y + vp.height - 100);
    await page.mouse.down();
    await expect(page.locator(".marquee")).toHaveCount(0);
    await page.mouse.up();
    await expect(page.locator(".card.selected")).toHaveCount(0);
  });

  test("the selected cards then drag together", async ({ app: page }) => {
    const s1 = await box(page, '[data-card-id="s1"]');
    const s2 = await box(page, '[data-card-id="s2"]');
    await drag(page, { x: s1.x - 15, y: s1.y - 15 }, { x: s2.x + 20, y: s2.y + 20 });
    await drag(page, { x: s1.x + 100, y: s1.y + 60 }, { x: s1.x + 160, y: s1.y + 260 });
    expect((await box(page, '[data-card-id="s1"]')).y - s1.y).toBeCloseTo(200, 0);
    expect((await box(page, '[data-card-id="s2"]')).y - s2.y).toBeCloseTo(200, 0);
  });
});

test.describe("selecting with a box in the timeline", () => {
  /** Empty timeline space to the right of a row's last card. */
  const rightOf = async (page: Page, id: string, dy = 0) => {
    const b = await box(page, `[data-card-id="${id}"]`);
    return { x: b.x + b.width + 150, y: b.y + b.height / 2 + dy };
  };

  test("left-drag on empty space selects the scenes it touches, instead of what was selected", async ({ app: page }) => {
    await card(page, "s1").click();
    const before = await box(page, '[data-card-id="c3"]');
    const from = await rightOf(page, "c4");
    const c2 = await box(page, '[data-card-id="c2"]');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(c2.x + 40, from.y + 20, { steps: 6 });
    await expect(page.locator(".timeline .marquee")).toBeVisible();
    await expect.poll(() => selectedIds(page)).toEqual(["c2", "c3", "c4"]);
    await page.mouse.up();
    await expect(page.locator(".marquee")).toHaveCount(0);
    expect(await selectedIds(page)).toEqual(["c2", "c3", "c4"]);
    // Nothing moved, no text got selected, and Ctrl+C copies the cards.
    expect(await box(page, '[data-card-id="c3"]')).toEqual(before);
    expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).toBe("");
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("a box across a section's row picks up the section only if it touches its name", async ({ app: page }) => {
    const sectionSelected = page.locator('[data-divider-id="d4"].selected');
    // From the end of act I, down and left into act II, well right of the "Act II" label.
    const from = await rightOf(page, "c4");
    const c7 = await box(page, '[data-card-id="c7"]');
    await drag(page, from, { x: c7.x + 100, y: c7.y + 40 });
    expect(await selectedIds(page)).toEqual(["c3", "c4", "c7", "c8", "c9"]);
    await expect(sectionSelected).toHaveCount(0);

    // Shift+drag a box that reaches the label: adds it, and the scenes it crosses.
    const c1 = await box(page, '[data-card-id="c1"]');
    await page.keyboard.down("Shift");
    await drag(page, from, { x: c1.x + 10, y: c1.y + c1.height + 30 });
    await page.keyboard.up("Shift");
    await expect(sectionSelected).toHaveCount(1);
    expect(await selectedIds(page)).toEqual(["c1", "c2", "c3", "c4", "c7", "c8", "c9"]);
  });

  test("holding the pointer below the timeline scrolls it and keeps selecting", async ({ app: page }) => {
    const timeline = page.locator(".pane.timeline");
    expect(await timeline.evaluate((el) => el.scrollTop)).toBe(0);
    const pane = await box(page, ".pane.timeline");
    const from = await rightOf(page, "c9");
    const c6 = await box(page, '[data-card-id="c6"]');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(c6.x + 100, pane.y + pane.height + 50, { steps: 6 });
    await expect.poll(() => selectedIds(page), { timeout: 5000 }).toEqual(["c11", "c12", "c6", "c7", "c8", "c9"]);
    expect(await timeline.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.mouse.up();
    await expect(page.locator(".divider.selected")).toHaveCount(0);
  });

  test("a plain click on empty timeline space clears the selection; a double-click still adds a scene", async ({ app: page }) => {
    await card(page, "c1").click();
    const spot = await rightOf(page, "c4");
    await page.mouse.click(spot.x, spot.y);
    await expect(page.locator(".card.selected")).toHaveCount(0);
    await expect(page.locator(".marquee")).toHaveCount(0);
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator(".card.editing .num")).toHaveText("5");
  });
});

test.describe("Ctrl+A", () => {
  test("over the scratch area: selects every scratch card", async ({ app: page }) => {
    const vp = await box(page, ".viewport");
    await page.mouse.move(vp.x + vp.width - 200, vp.y + vp.height - 100);
    await page.keyboard.press("Control+a");
    expect(await selectedIds(page)).toEqual(["s1", "s2", "s3", "s4", "s5"]);
  });

  test("over the timeline: selects every scene and divider", async ({ app: page }) => {
    await page.mouse.move(700, 150);
    await page.keyboard.press("Control+a");
    await expect(page.locator(".timeline .card.selected")).toHaveCount(12);
    await expect(page.locator(".divider.selected")).toHaveCount(3);
    await expect(page.locator(".scratch .card.selected")).toHaveCount(0);
    await expect(page.locator(".sel-count")).toHaveText("15 selected");
  });

  test("elsewhere: selects everything", async ({ app: page }) => {
    await page.mouse.move(700, 15);
    await page.keyboard.press("Control+a");
    await expect(page.locator(".sel-count")).toHaveText("20 selected");
  });

  test("while typing: selects the text, as usual", async ({ app: page }) => {
    await card(page, "c1").locator(".text").dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("INT. NEW PLACE - DAY");
    await expect(card(page, "c1").locator("textarea.edit")).toHaveValue("INT. NEW PLACE - DAY");
  });
});

test.describe("the selection bar", () => {
  const WIDTHS = [1440, 1200, 1000, 900, 800, 768];
  /** The top bar's title, selection bar and file name follow one another, none running into the next. */
  async function expectClear(page: Page, width: number) {
    await page.setViewportSize({ width, height: 700 });
    const [title, bar, file] = [await box(page, ".board-title, .board-title-input"), await box(page, ".selbar"), await box(page, ".file-status")];
    expect(bar.x, `clear of the title at ${width}px`).toBeGreaterThan(title.x + title.width);
    expect(file.x, `clear of the file's name at ${width}px`).toBeGreaterThan(bar.x + bar.width);
    // What's after it is where it always is.
    const theme = await box(page, ".theme-toggle");
    expect(theme.x + theme.width).toBeLessThanOrEqual(width);
  }

  servedTest("keeps clear of the project's title and the file's name in any window, however long they are", async ({ served: page }) => {
    const long = "The Night Bus to the Far End of the Long Coast Road and Back Again Before Morning";
    await openSampleBoard(page, `${long}.scenery`);
    await card(page, "c1").click();
    for (const width of WIDTHS) await expectClear(page, width);
    await page.locator(".board-title").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type(long);
    await page.keyboard.press("Enter");
    await card(page, "c1").click();
    for (const width of WIDTHS) await expectClear(page, width);
    // Nor while that long title's being changed.
    await page.locator(".board-title").click();
    await expect(page.locator(".board-title-input")).toBeFocused();
    for (const width of WIDTHS) await expectClear(page, width);
  });

  for (const name of ["Up.scenery", "The Last Fare.scenery"])
    servedTest(`where there's room for it all, nothing in the top bar moves when something's selected: ${name}`, async ({ served: page }) => {
      await openSampleBoard(page, name);
      const where = () =>
        page.locator(".topbar > :not(.topbar-middle), .file-name").evaluateAll((els) => els.map((el) => [el.className, el.getBoundingClientRect().x, el.getBoundingClientRect().width]));
      for (const width of [1440, 1200]) {
        await page.setViewportSize({ width, height: 700 });
        await page.keyboard.press("Escape");
        await expect(page.locator(".selbar")).toHaveCount(0);
        const before = await where();
        await card(page, "c1").click();
        await expect(page.locator(".selbar")).toBeVisible();
        expect(await where()).toEqual(before);
      }
    });

  test("in a narrow window it goes without words, its buttons still named and all there to press", async ({ app: page }) => {
    const titleWidth = async () => (await box(page, ".board-title")).width;
    const whole = await titleWidth();
    await card(page, "c1").click();
    const word = page.locator(".selbar .bar-btn > span", { hasText: "Duplicate" });
    await expect(word).toBeVisible();
    for (const width of [1000, 900]) {
      await expectClear(page, width);
      await expect(word).toBeHidden();
      // Nothing of the title is given up for it, not even a fraction of a pixel, which would cost it letters.
      expect(await titleWidth()).toBe(whole);
    }
    const bar = page.getByRole("toolbar", { name: "Selection" });
    await expect(bar.getByRole("group", { name: "Colour" }).getByRole("button")).toHaveCount(9);
    await bar.getByRole("button", { name: "purple" }).click();
    await expect(bar.getByRole("button", { name: "purple" })).toHaveAttribute("aria-pressed", "true");
    await bar.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    await bar.getByRole("button", { name: "Delete" }).click();
    await expect(page.locator(".timeline .card")).toHaveCount(12);
  });
});
