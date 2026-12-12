import type { Page } from "@playwright/test";
import { test as base } from "@playwright/test";
import { test, expect, box } from "./fixtures";
import { test as servedTest, controls, loadSample } from "./fakeFiles";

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
    await drag(page, { x: s4.x - 10, y: s4.y + s4.height + 10 }, { x: s4.x + 30, y: s4.y + s4.height - 30 });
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
    expect(await selectedIds(page)).toEqual(["c2", "c3", "c4"]);
    await page.screenshot({ path: "test-results/timeline-box.png" });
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
    await expect(page.locator(".act.selected")).toHaveCount(0);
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

  test("over the timeline: selects every scene and act break", async ({ app: page }) => {
    await page.mouse.move(700, 150);
    await page.keyboard.press("Control+a");
    await expect(page.locator(".timeline .card.selected")).toHaveCount(12);
    await expect(page.locator(".act.selected")).toHaveCount(3);
    await expect(page.locator(".scratch .card.selected")).toHaveCount(0);
    await expect(page.locator(".sel-count")).toHaveText("15 selected");
  });

  test("elsewhere: selects everything", async ({ app: page }) => {
    await page.mouse.move(700, 15);
    await page.keyboard.press("Control+a");
    await expect(page.locator(".sel-count")).toHaveText("20 selected");
  });

  test("while typing: selects the text, as usual", async ({ app: page }) => {
    await card(page, "c1").locator(".heading .text").dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("INT. NEW PLACE - DAY");
    await expect(card(page, "c1").locator("textarea.heading")).toHaveValue("INT. NEW PLACE - DAY");
  });
});

test("? opens the mouse and keyboard sheet; Esc closes it", async ({ app: page }) => {
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Mouse and keyboard" });
  await expect(help).toBeVisible();
  await expect(help).toContainText("Middle-drag");
  await expect(help).toContainText("Ctrl+A");
  await page.screenshot({ path: "test-results/help.png" });
  // The board's keys are off while it's open.
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
  await expect(page.locator(".timeline .card")).toHaveCount(12);

  await page.getByRole("button", { name: "Mouse and keyboard help" }).click();
  await expect(help).toBeVisible();
  await help.getByRole("button", { name: "Close" }).click();
  await expect(help).toHaveCount(0);
});

test("the browser tab shows the board's name", async ({ app: page }) => {
  await expect(page).toHaveTitle("The Last Fare · Scenery");
  await page.locator(".board-title").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Night Shift");
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle("Night Shift · Scenery");
  expect(await page.locator('link[rel="icon"]').getAttribute("href")).toMatch(/^data:image\/svg\+xml/);
});

servedTest("a new, empty board says how to begin", async ({ served: page }) => {
  await expect(page).toHaveTitle("Scenery");
  await controls(page, { save: "Heist.scenes.json" });
  await page.getByRole("button", { name: "New board…" }).click();
  await expect(page.locator(".flow-empty")).toContainText("Double-click here to add a scene");
  await expect(page.locator(".scratch-empty")).toContainText("Double-click anywhere here");
  await page.screenshot({ path: "test-results/empty-board.png" });

  const vp = await box(page, ".viewport");
  await page.mouse.dblclick(vp.x + 300, vp.y + 200);
  await page.keyboard.type("An idea");
  await page.keyboard.press("Escape");
  await expect(page.locator(".scratch-empty")).toHaveCount(0);

  // Double-clicking right on the hint works too.
  const hint = await box(page, ".flow-empty");
  await page.mouse.dblclick(hint.x + hint.width / 2, hint.y + hint.height / 2);
  await page.keyboard.type("INT. BANK - DAY");
  await page.keyboard.press("Escape");
  await expect(page.locator(".flow-empty")).toHaveCount(0);
  await expect(page.locator(".timeline .card .heading .text")).toHaveText(["INT. BANK - DAY"]);
});

test("dragging in the scratch area leaves no faded copy behind", async ({ app: page }) => {
  const s1 = await box(page, '[data-card-id="s1"]');
  await page.mouse.move(s1.x + 100, s1.y + 60);
  await page.mouse.down();
  await page.mouse.move(s1.x + 300, s1.y + 160, { steps: 6 });
  await expect(page.locator(".drag-layer .ghost")).toHaveCount(1);
  await expect(card(page, "s1")).toBeHidden();
  await page.screenshot({ path: "test-results/scratch-drag.png" });
  await page.mouse.up();
  await expect(card(page, "s1")).toBeVisible();
  expect((await box(page, '[data-card-id="s1"]')).x - s1.x).toBeCloseTo(200, 0);

  // Esc mid-drag brings it back where it was.
  await page.mouse.move(s1.x + 300, s1.y + 160);
  await page.mouse.down();
  await page.mouse.move(s1.x + 500, s1.y + 260, { steps: 6 });
  await expect(card(page, "s1")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(card(page, "s1")).toBeVisible();
  await page.mouse.up();
  expect((await box(page, '[data-card-id="s1"]')).x - s1.x).toBeCloseTo(200, 0);
});

base("an unexpected error shows a message instead of failing silently", async ({ page }) => {
  await loadSample(page);
  await page.evaluate(() => setTimeout(() => { throw new Error("test failure"); }));
  await expect(page.locator(".banner")).toContainText("Something went wrong in Scenery (test failure)");
  await page.evaluate(() => {
    void Promise.reject(new Error("async failure"));
  });
  await expect(page.locator(".banner")).toContainText("async failure");
});
