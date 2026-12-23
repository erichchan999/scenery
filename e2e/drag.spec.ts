import type { Locator, Page } from "@playwright/test";
import { test, expect, box } from "./fixtures";

type Pt = { x: number; y: number };

const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const order = (page: Page) => page.locator(".timeline .card").evaluateAll((els) => els.map((e) => e.getAttribute("data-card-id")));
const scratchIds = (page: Page) => page.locator(".scratch .card").evaluateAll((els) => els.map((e) => e.getAttribute("data-card-id")));

async function center(target: Locator): Promise<Pt> {
  const b = (await target.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** A point in a card's left or right half (where a drop goes before or after it). */
async function half(target: Locator, side: "left" | "right"): Promise<Pt> {
  const b = (await target.boundingBox())!;
  return { x: b.x + b.width * (side === "left" ? 0.25 : 0.75), y: b.y + b.height / 2 };
}
async function press(page: Page, from: Pt) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
}
async function drag(page: Page, from: Pt, to: Pt) {
  await press(page, from);
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}
/** Bottom right of the scratch area: empty in the sample board. */
async function emptyScratchSpot(page: Page): Promise<Pt> {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 300, y: vp.y + vp.height - 130 };
}

test.describe("in the scratch area", () => {
  test("drag a card to move it; undo puts it back", async ({ app: page }) => {
    const before = await box(page, '[data-card-id="s1"]');
    const other = await box(page, '[data-card-id="s2"]');
    const from = await center(card(page, "s1"));
    await drag(page, from, { x: from.x + 300, y: from.y + 40 });
    const after = await box(page, '[data-card-id="s1"]');
    expect(after.x - before.x).toBeCloseTo(300, 0);
    expect(after.y - before.y).toBeCloseTo(40, 0);
    expect(await box(page, '[data-card-id="s2"]')).toEqual(other);

    await page.keyboard.press("Control+z");
    expect(await box(page, '[data-card-id="s1"]')).toEqual(before);
  });

  test("the card follows the pointer exactly when zoomed out", async ({ app: page }) => {
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    const before = await box(page, '[data-card-id="s2"]');
    const from = await center(card(page, "s2"));
    await drag(page, from, { x: from.x + 128, y: from.y + 64 });
    const after = await box(page, '[data-card-id="s2"]');
    expect(after.x - before.x).toBeCloseTo(128, 0);
    expect(after.y - before.y).toBeCloseTo(64, 0);
  });

  test("while dragging, the card leaves its spot; Esc puts it back", async ({ app: page }) => {
    const s1 = await box(page, '[data-card-id="s1"]');
    await page.mouse.move(s1.x + 100, s1.y + 60);
    await page.mouse.down();
    await page.mouse.move(s1.x + 300, s1.y + 160, { steps: 6 });
    await expect(page.locator(".drag-layer .ghost")).toHaveCount(1);
    await expect(card(page, "s1")).toBeHidden();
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

  test("Shift+drag on empty space selects the cards it touches; they then move together", async ({ app: page }) => {
    const s1 = await box(page, '[data-card-id="s1"]');
    const s2 = await box(page, '[data-card-id="s2"]');
    await page.keyboard.down("Shift");
    await drag(page, { x: s1.x - 15, y: s1.y - 15 }, { x: s2.x + 20, y: s2.y + 20 });
    await page.keyboard.up("Shift");
    await expect(page.locator(".scratch .card.selected")).toHaveCount(2);
    await expect(page.locator(".marquee")).toHaveCount(0);

    const from = await center(card(page, "s1"));
    await drag(page, from, { x: from.x + 60, y: from.y + 200 });
    expect((await box(page, '[data-card-id="s1"]')).y - s1.y).toBeCloseTo(200, 0);
    expect((await box(page, '[data-card-id="s2"]')).y - s2.y).toBeCloseTo(200, 0);
    await expect(page.locator(".scratch .card")).toHaveCount(5);
  });
});

test.describe("in the timeline", () => {
  test("drag a scene to reorder; numbers follow; undo restores", async ({ app: page }) => {
    const start = await order(page);
    await drag(page, await center(card(page, "c1")), await half(card(page, "c4"), "left"));
    expect(await order(page)).toEqual(["c2", "c3", "c1", "c4", ...start.slice(4)]);
    await expect(card(page, "c1").locator(".num")).toHaveText("3");
    await page.keyboard.press("Control+z");
    expect(await order(page)).toEqual(start);
  });

  test("zoomed out, the preview is as small as the scenes and the drop lands where it points", async ({ app: page }) => {
    await page.getByRole("button", { name: "Zoom the timeline out" }).click();
    await page.getByRole("button", { name: "Zoom the timeline out" }).click();
    await expect(page.locator(".cards-toolbar .zoom-controls .pct")).toHaveText("64%");
    const start = await order(page);
    const c1 = await box(page, '.timeline [data-card-id="c1"]');
    await press(page, { x: c1.x + c1.width * 0.25, y: c1.y + c1.height / 2 });
    const to = await half(card(page, "c4"), "left");
    await page.mouse.move(to.x, to.y, { steps: 8 });
    // Held where it was grabbed, at the size the timeline draws it.
    const ghost = await box(page, ".drag-layer .ghost");
    expect(ghost.width).toBeCloseTo(c1.width, 0);
    expect(ghost.height).toBeCloseTo(c1.height, 0);
    expect(ghost.x).toBeCloseTo(to.x - c1.width * 0.25, 0);
    await page.mouse.up();
    expect(await order(page)).toEqual(["c2", "c3", "c1", "c4", ...start.slice(4)]);
  });

  test("shows a marker and a preview while dragging; Esc cancels", async ({ app: page }) => {
    const start = await order(page);
    await press(page, await center(card(page, "c2")));
    await page.mouse.move(...Object.values(await half(card(page, "c7"), "left")) as [number, number], { steps: 8 });
    await expect(page.locator(".drop-marker")).toBeVisible();
    await expect(page.locator(".drag-layer .ghost")).toHaveCount(1);
    await expect(card(page, "c2")).toHaveClass(/dragged/);
    // Its spot stays open, so the row holds still.
    await expect(card(page, "c2")).toBeHidden();
    const gap = (await page.locator(".timeline .slot").nth(1).boundingBox())!;
    expect(gap.width).toBeGreaterThan(100);
    await page.keyboard.press("Enter"); // held, it can't be written on
    await page.keyboard.press("Escape");
    await expect(card(page, "c2")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(".drag-layer")).toHaveCount(0);
    await expect(page.locator(".card textarea")).toHaveCount(0);
    expect(await order(page)).toEqual(start);
    await expect(card(page, "c2")).toHaveClass(/selected/); // Esc cancelled the drag, not the selection
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("a scene deleted in the middle of its drag is gone from the hand too, and nothing's dropped", async ({ app: page }) => {
    const before = await order(page);
    const from = await center(card(page, "c2"));
    await press(page, from);
    await page.mouse.move(from.x + 60, from.y + 10, { steps: 4 });
    await expect(page.locator(".drag-layer .ghost")).toHaveCount(1);
    await page.keyboard.press("Delete");
    await expect(card(page, "c2")).toHaveCount(0);
    await page.mouse.move(from.x + 400, from.y + 10, { steps: 4 });
    await expect(page.locator(".drag-layer")).toHaveCount(0);
    await page.mouse.up();
    expect(await order(page)).toEqual(before.filter((id) => id !== "c2"));
    await page.keyboard.press("Control+z");
    expect(await order(page)).toEqual(before);
  });

  test("still holding Shift, dragging one of the selected scenes moves them all", async ({ app: page }) => {
    await card(page, "c3").click();
    await card(page, "c2").click({ modifiers: ["Shift"] });
    await page.keyboard.down("Shift");
    await drag(page, await center(card(page, "c2")), await emptyScratchSpot(page));
    await page.keyboard.up("Shift");
    expect(await scratchIds(page)).toEqual(expect.arrayContaining(["c2", "c3"]));
    await expect(card(page, "c2")).toHaveClass(/selected/);
    await expect(card(page, "c3")).toHaveClass(/selected/);
  });

  test("several selected scenes move as a block, in story order", async ({ app: page }) => {
    await card(page, "c3").click();
    await card(page, "c2").click({ modifiers: ["Shift"] });
    await press(page, await center(card(page, "c2")));
    // Scene 12 is below the visible part of the timeline: scroll to it mid-drag.
    await card(page, "c12").scrollIntoViewIfNeeded();
    const target = await half(card(page, "c12"), "right");
    await page.mouse.move(target.x, target.y, { steps: 10 });
    await page.mouse.up();
    expect((await order(page)).slice(-3)).toEqual(["c12", "c2", "c3"]);
  });

  test("a divider dragged takes its cards with it, before or after another's: never in among them", async ({ app: page }) => {
    const labels = page.locator(".divider-label");
    const act2 = labels.getByText("Act II", { exact: true });
    const before = await order(page);
    // Held over the tops of Act I's cards, it'd go above the lot of them.
    const c2 = (await card(page, "c2").boundingBox())!;
    await press(page, await center(act2));
    await page.mouse.move(c2.x + c2.width / 2, c2.y + 10, { steps: 8 });
    await expect(page.locator('[data-divider-id="d4"]')).toBeHidden();
    await expect(card(page, "c5")).toBeHidden(); // it goes too
    await expect(page.locator(".drag-count")).toHaveText("6");
    const line = await box(page, ".drop-marker.across");
    expect(line.y).toBeLessThan((await box(page, '[data-divider-id="d0"]')).y);
    await page.mouse.up();
    await expect(labels).toHaveText(["Act II", "Act I", "Act III"]);
    expect(await order(page)).toEqual(["c5", "c6", "c7", "c8", "c9", "c1", "c2", "c3", "c4", "c10", "c11", "c12"]);
    await expect(card(page, "c5").locator(".num")).toHaveText("1");

    // One step to take back.
    await page.keyboard.press("Control+z");
    await expect(labels).toHaveText(["Act I", "Act II", "Act III"]);
    expect(await order(page)).toEqual(before);

    // Let go over its own cards, it stays where it is.
    await drag(page, await center(act2), await half(card(page, "c5"), "right"));
    expect(await order(page)).toEqual(before);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("a tiny drag on a selected card doesn't start editing", async ({ app: page }) => {
    await card(page, "c1").click();
    const from = await center(card(page, "c1").locator(".text"));
    await drag(page, from, { x: from.x + 8, y: from.y + 3 });
    await expect(page.locator(".card.editing")).toHaveCount(0);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("passing through the timeline's edge on the way in doesn't scroll it", async ({ app: page }) => {
    const tl = page.locator(".pane.timeline");
    await press(page, await center(card(page, "s1")));
    const target = await half(card(page, "c6"), "left");
    await page.mouse.move(target.x, target.y, { steps: 6 });
    await page.mouse.up();
    expect(await tl.evaluate((el) => el.scrollTop)).toBe(0);
  });

  test("dragging near the bottom edge scrolls the timeline", async ({ app: page }) => {
    const tl = page.locator(".pane.timeline");
    expect(await tl.evaluate((el) => el.scrollTop)).toBe(0);
    const t = await box(page, ".pane.timeline");
    await press(page, await center(card(page, "s3")));
    await page.mouse.move(t.x + 400, t.y + t.height - 6, { steps: 8 });
    await expect.poll(() => tl.evaluate((el) => el.scrollTop)).toBeGreaterThan(40);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });
});

test.describe("between the two", () => {
  test("drag a scratch card into the timeline", async ({ app: page }) => {
    await drag(page, await center(card(page, "s1")), await half(card(page, "c5"), "left"));
    expect((await order(page)).slice(3, 6)).toEqual(["c4", "s1", "c5"]);
    await expect(card(page, "s1").locator(".num")).toHaveText("5");
    expect(await scratchIds(page)).not.toContain("s1");
    await page.keyboard.press("Control+z");
    expect(await scratchIds(page)).toContain("s1");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
  });

  test("held over a timeline with nothing in it, a card lights up the first place there, where it goes", async ({ app: page }) => {
    const pane = await box(page, ".pane.timeline");
    await page.mouse.move(pane.x + pane.width / 2, pane.y + 40);
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    const first = await box(page, ".flow-empty .place");
    await press(page, await center(card(page, "s2")));
    await page.mouse.move(pane.x + pane.width * 0.7, pane.y + pane.height * 0.7, { steps: 8 });
    await expect(page.locator(".flow-empty.held")).toHaveCount(1);
    await expect(page.locator(".drop-marker")).toHaveCount(0); // there's nothing yet for it to go between
    await page.mouse.up();
    await expect(page.locator(".flow-empty")).toHaveCount(0);
    expect(await order(page)).toEqual(["s2"]);
    const dropped = await box(page, '[data-card-id="s2"]');
    expect(dropped.x).toBeCloseTo(first.x, 0);
    expect(dropped.y).toBeCloseTo(first.y, 0);
    expect(dropped.width).toBeCloseTo(first.width, 0);
    expect(dropped.height).toBeCloseTo(first.height, 0);
  });

  test("drag a timeline card out into the scratch area", async ({ app: page }) => {
    const spot = await emptyScratchSpot(page);
    await drag(page, await center(card(page, "c2")), spot);
    expect(await order(page)).not.toContain("c2");
    expect(await scratchIds(page)).toContain("c2");
    // Grabbed by its middle, so it lands centred on the pointer.
    const c = await center(card(page, "c2"));
    expect(c.x).toBeCloseTo(spot.x, 0);
    expect(c.y).toBeCloseTo(spot.y, 0);
    await expect(card(page, "c2").locator(".num")).toHaveCount(0);
    await expect(card(page, "c3").locator(".num")).toHaveText("2");
  });

  test("dividers can't go in the scratch area", async ({ app: page }) => {
    const label = page.locator(".divider-label").getByText("Act II", { exact: true });
    await press(page, await center(label));
    const spot = await emptyScratchSpot(page);
    await page.mouse.move(spot.x, spot.y, { steps: 8 });
    await expect(page.locator(".drag-layer.invalid")).toHaveCount(1);
    const cursor = await page.evaluate((p) => getComputedStyle(document.elementFromPoint(p.x, p.y)!).cursor, spot);
    expect(cursor).toBe("not-allowed");
    await page.mouse.up();
    await expect(page.locator(".divider-label")).toHaveText(["Act I", "Act II", "Act III"]);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });

  test("dropping outside both areas does nothing", async ({ app: page }) => {
    const start = await order(page);
    await drag(page, await center(card(page, "c1")), { x: 700, y: 15 });
    expect(await order(page)).toEqual(start);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
  });
});
