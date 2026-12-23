import type { Page } from "@playwright/test";
import { test as base } from "@playwright/test";
import { test, expect, box, cutFirstLines, timelineEndSpot } from "./fixtures";
import { test as servedTest, loadSample } from "./fakeFiles";

/** A spot in the scratch area with no card under it (top right). */
async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 160, y: vp.y + 70 };
}

test("timeline shows numbered scenes under act dividers", async ({ app: page }) => {
  await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  await expect(page.locator(".divider-label")).toHaveText(["Act I", "Act II", "Act III"]);
  // Just the names: no count, no hints, no undo buttons, one action button.
  await expect(page.locator(".timeline .pane-label")).toHaveText("Timeline");
  await expect(page.locator(".scratch .pane-label")).toHaveText("Scratch");
  // A bar along the top of the tab, as the Script tab has: its menu at the start, then Add Divider; its help at the end; the timeline under it.
  await expect(page.locator(".cards-toolbar > button, .cards-toolbar .tab-menu-button")).toHaveText([/^Cards/, "Add Divider", "?"]);
  await expect(page.locator(".cards-toolbar .zoom-controls")).toHaveAccessibleName("Timeline zoom");
  await expect(page.locator(".timeline .pane-head .zoom-controls")).toHaveCount(0);
  // The zoom right by the ?, at the end.
  const zoomBox = await box(page, ".cards-toolbar .zoom-controls");
  await expect(page.locator(".timeline .pane-head button", { hasText: "Add Divider" })).toHaveCount(0);
  const bar = await box(page, ".cards-toolbar");
  const menu = await box(page, ".cards-toolbar .tab-menu-button");
  const help = await box(page, ".cards-toolbar .help-button");
  const timeline = await box(page, ".timeline");
  expect(menu.x - bar.x).toBeLessThan(24);
  expect(bar.x + bar.width - (help.x + help.width)).toBeLessThan(24);
  expect(help.x - (zoomBox.x + zoomBox.width)).toBeLessThan(20);
  expect(help.x - (zoomBox.x + zoomBox.width)).toBeGreaterThanOrEqual(0);
  expect(timeline.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await expect(page.locator(".cards-toolbar")).toHaveCSS("border-bottom-style", "solid");
  await expect(page.getByRole("button", { name: /undo|redo/i })).toHaveCount(0);

  // Each divider starts its own row, above the first scene of its act.
  const act2 = await box(page, '[data-divider-id="d4"]');
  const scene5 = await box(page, '.timeline [data-card-id="c5"]');
  const scene4 = await box(page, '.timeline [data-card-id="c4"]');
  expect(act2.y).toBeGreaterThan(scene4.y + scene4.height - 1);
  expect(scene5.y).toBeGreaterThan(act2.y);
  expect(scene5.x).toBeLessThan(scene4.x);
});

test("sample sluglines (each card's first line) show in full on every card", async ({ app: page }) => {
  expect(await cutFirstLines(page)).toEqual([]);
});

test("the board's title stands out from the buttons beside it", async ({ app: page }) => {
  const look = (selector: string) =>
    page.locator(selector).evaluate((e) => {
      const s = getComputedStyle(e);
      return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), color: s.color };
    });
  const title = await look(".board-title");
  const file = await look(".file-menu-button");
  expect(title.size).toBeGreaterThan(file.size + 2);
  expect(title.weight).toBeGreaterThanOrEqual(600);
  expect(title.color).toBe(await page.evaluate(() => getComputedStyle(document.body).color));
  expect(title.color).not.toBe(file.color);
});

test("the title's box grows with what's typed in it, so all of it shows, up to a limit that leaves room for the rest", async ({ app: page }) => {
  await page.locator(".board-title").click();
  const input = page.locator(".board-title-input");
  // (Whole pixels, and WebKit rounds one up and the other down.)
  const sizes = () => input.evaluate((e: HTMLInputElement) => ({ shown: e.clientWidth + 1, needed: e.scrollWidth }));
  await page.keyboard.type("Heist");
  const short = await sizes();
  expect(short.needed).toBeLessThanOrEqual(short.shown);
  await page.keyboard.type(" at the harbour, revised");
  const long = await sizes();
  expect(long.shown).toBeGreaterThan(short.shown);
  expect(long.needed).toBeLessThanOrEqual(long.shown);
  await page.keyboard.type(", and then some more of it than anyone would ever call a film");
  expect((await sizes()).shown).toBeLessThanOrEqual(361);
  await page.keyboard.press("Escape");
});

test("scratch area shows its loose cards", async ({ app: page }) => {
  await expect(page.locator(".scratch .card")).toHaveCount(5);
  await expect(page.locator(".scratch .card").first()).toContainText("Flashback?");
  // Each card sits at its own stored position (start camera: pan 24,44, 100%).
  const vp = await box(page, ".viewport");
  const stored: Record<string, [number, number]> = { s1: [40, 40], s2: [300, 70], s3: [580, 30], s4: [130, 240], s5: [430, 260] };
  for (const [id, [x, y]] of Object.entries(stored)) {
    const b = await box(page, `[data-card-id="${id}"]`);
    expect(b.x - vp.x, id).toBeCloseTo(24 + x, 2);
    expect(b.y - vp.y, id).toBeCloseTo(44 + y, 2);
  }
});

test("dragging the split bar resizes the panes; double-click resets", async ({ app: page }) => {
  const before = await box(page, ".timeline");
  const bar = await box(page, ".splitbar");
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2 + 120, { steps: 6 });
  await page.mouse.up();
  const after = await box(page, ".timeline");
  expect(after.height).toBeGreaterThan(before.height + 110);
  expect(after.height).toBeLessThan(before.height + 130);

  await page.locator(".splitbar").dblclick();
  expect(Math.abs((await box(page, ".timeline")).height - before.height)).toBeLessThan(2);

  // Not with the right button.
  await page.mouse.move(bar.x + 200, bar.y + bar.height / 2);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(bar.x + 200, bar.y + 120, { steps: 6 });
  await page.mouse.up({ button: "right" });
  expect(Math.abs((await box(page, ".timeline")).height - before.height)).toBeLessThan(2);
});

test("split bar stops before either pane disappears", async ({ app: page }) => {
  const bar = await box(page, ".splitbar");
  await page.mouse.move(bar.x + 200, bar.y + 3);
  await page.mouse.down();
  await page.mouse.move(bar.x + 200, 5, { steps: 4 });
  await page.mouse.up();
  expect((await box(page, ".timeline")).height).toBeGreaterThan(80);
});

/** Middle-drag: how you move around the scratch area. */
async function middleDrag(page: Page, from: { x: number; y: number }, dx: number, dy: number, steps = 5) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(from.x + dx, from.y + dy, { steps });
  await page.mouse.up({ button: "middle" });
}

test("middle-dragging pans the scratch area, even starting on a card", async ({ app: page }) => {
  // Select some text first. On Linux, releasing the middle button pastes the
  // last text selected, which must not become a new card. (The browser keeps
  // it between tests, so without this the check below would depend on which
  // tests ran before this one.)
  await page.locator('.timeline [data-card-id="c1"] .text').dblclick();
  await expect(page.locator(".timeline textarea.edit")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Escape");
  await expect(page.locator("textarea")).toHaveCount(0);

  const card = '.scratch [data-card-id="s1"]';
  const other = '.scratch [data-card-id="s2"]';
  const before = await box(page, card);
  const otherBefore = await box(page, other);
  await middleDrag(page, await emptyScratchSpot(page), -150, 80);
  const after = await box(page, card);
  expect(after.x - before.x).toBeCloseTo(-150, 0);
  expect(after.y - before.y).toBeCloseTo(80, 0);

  // Starting on a card moves the view, not the card.
  const s2 = await box(page, other);
  await middleDrag(page, { x: s2.x + 100, y: s2.y + 60 }, 50, 30);
  const s2after = await box(page, other);
  expect(s2after.x - otherBefore.x).toBeCloseTo(-100, 0);
  expect(s2after.y - otherBefore.y).toBeCloseTo(110, 0);
  await expect(page.locator(".scratch .card")).toHaveCount(5);
  await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
});

test("the wheel zooms the scratch area around the cursor, with Ctrl or without; Shift+wheel goes sideways", async ({ app: page }) => {
  const card = '.scratch [data-card-id="s2"]';
  const pct = page.locator(".scratch .zoom-controls .pct");
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);

  /** Turns the wheel, and checks the card kept its place relative to the cursor's spot, which stayed put. */
  const zoomBy = async (dy: number, shows: string) => {
    const b = await box(page, card);
    await page.mouse.wheel(0, dy);
    await expect(pct).toHaveText(shows);
    const c = await box(page, card);
    const k = c.width / b.width;
    expect(k).toBeCloseTo(Math.exp(-dy * 0.002), 2);
    expect(c.x - spot.x).toBeCloseTo((b.x - spot.x) * k, 0);
    expect(c.y - spot.y).toBeCloseTo((b.y - spot.y) * k, 0);
  };
  await zoomBy(-200, "149%");
  await zoomBy(300, "82%");
  await page.keyboard.down("Control");
  await zoomBy(-100, "100%");
  await page.keyboard.up("Control");
  // The page itself didn't zoom.
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);

  const a = await box(page, card);
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 100);
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await box(page, card)).x).toBeCloseTo(a.x - 100, 0);
  expect((await box(page, card)).y).toBeCloseTo(a.y, 0);
  await expect(pct).toHaveText("100%");
});

test("the wheel turning while it's held to pan, or while a box is drawn, doesn't zoom the scratch area", async ({ app: page }) => {
  const card = '.scratch [data-card-id="s1"]';
  const pct = page.locator(".scratch .zoom-controls .pct");
  const spot = await emptyScratchSpot(page);
  const before = await box(page, card);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(spot.x - 60, spot.y + 40, { steps: 3 });
  await page.mouse.wheel(0, -200);
  await page.mouse.move(spot.x - 100, spot.y + 60, { steps: 3 });
  await page.mouse.up({ button: "middle" });
  const after = await box(page, card);
  expect(after.x - before.x).toBeCloseTo(-100, 0);
  expect(after.y - before.y).toBeCloseTo(60, 0);
  await expect(pct).toHaveText("100%");

  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x - 60, spot.y + 40, { steps: 3 });
  await expect(page.locator(".marquee")).toHaveCount(1);
  await page.mouse.wheel(0, -200);
  await page.mouse.up();
  await expect(pct).toHaveText("100%");
  // Let go, it zooms again.
  await page.mouse.wheel(0, -200);
  await expect(pct).toHaveText("149%");
});

test("writing past the scratch area's edge moves the view along with it, name, dots and all staying true", async ({ app: page }) => {
  const label = await box(page, ".scratch .pane-label");
  const before = await box(page, '[data-card-id="s1"]');
  await page.locator('[data-card-id="s5"] .text').dblclick(); // half out of view, at the bottom
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nAnd more.".repeat(8));
  await expect.poll(async () => (await box(page, '[data-card-id="s1"]')).y).toBeLessThan(before.y - 40);
  expect(await page.locator(".viewport").evaluate((el) => [el.scrollLeft, el.scrollTop])).toEqual([0, 0]);
  expect(await box(page, ".scratch .pane-label")).toEqual(label);
  await page.keyboard.press("Escape");

  // What's added lands where the pointer is.
  const spot = await emptyScratchSpot(page);
  await page.mouse.dblclick(spot.x, spot.y);
  const added = await box(page, ".card.editing");
  expect(Math.abs(added.x + added.width / 2 - spot.x)).toBeLessThan(1.5); // (cards go at whole pixels of the board)
  expect(Math.abs(added.y + added.height / 2 - spot.y)).toBeLessThan(1.5);
});

test("the scratch area's dots go with its cards, thinning out as it's zoomed out instead of crowding", async ({ app: page }) => {
  /** Where one of the dots is, in the viewport, and how far it is to the next. */
  const dots = () =>
    page.locator(".viewport").evaluate((el) => {
      const s = getComputedStyle(el);
      const [x, y] = s.backgroundPosition.split(", ")[1].split(" ").map(parseFloat);
      const step = parseFloat(s.backgroundSize.split(", ")[1]);
      return { x: x + step / 2, y: y + step / 2, step };
    });
  const vp = await box(page, ".viewport");
  const zoomOut = page.getByRole("button", { name: "Zoom out", exact: true });
  for (let i = 0; i < 9; i++) {
    const { x, y, step } = await dots();
    expect(step).toBeGreaterThanOrEqual(16);
    expect(step).toBeLessThan(33);
    // The corner of the board (0, 0), 40 to the left of s1 and above it, has a dot on it at any zoom.
    const s1 = await box(page, '[data-card-id="s1"]');
    const zoom = s1.width / 200;
    for (const off of [s1.x - vp.x - 40 * zoom - x, s1.y - vp.y - 40 * zoom - y]) {
      expect(Math.abs(off - Math.round(off / step) * step)).toBeLessThan(0.1);
    }
    await zoomOut.click();
  }
});

test("Ctrl+0 and Fit bring every scratch card into view", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  // (Not out of the window: Firefox says something else of where the pointer is then.)
  await middleDrag(page, spot, -1100, 200, 4);

  const allInside = async () => {
    const vp = await box(page, ".viewport");
    for (const b of await page.locator(".scratch .card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
      if (b.left < vp.x || b.top < vp.y || b.right > vp.x + vp.width || b.bottom > vp.y + vp.height) return false;
    }
    return true;
  };
  expect(await allInside()).toBe(false);
  await page.keyboard.press("Control+0");
  expect(await allInside()).toBe(true);

  await middleDrag(page, { x: spot.x - 900, y: spot.y }, 900, 0, 3);
  expect(await allInside()).toBe(false);
  await page.locator(".scratch").getByRole("button", { name: "Fit" }).click();
  expect(await allInside()).toBe(true);
});

test("zoom buttons step and reset", async ({ app: page }) => {
  const pct = page.locator(".scratch .zoom-controls .pct");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(pct).toHaveText("125%");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(pct).toHaveText("80%");
  await pct.click();
  await expect(pct).toHaveText("100%");
});

test("Ctrl+wheel over the timeline zooms its cards, keeping the scene under the pointer where it was", async ({ app: page }) => {
  const scene = '.timeline [data-card-id="c6"]';
  const section = await box(page, '[data-divider-id="d4"] .divider-label');
  const a = await box(page, scene);
  const at = { x: a.x + a.width / 2, y: a.y + a.height * 0.75 };
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).not.toHaveText("100%");

  // The card is drawn bigger, lettering and all, and takes that much room in its row.
  const b = await box(page, scene);
  expect(b.width).toBeGreaterThan(a.width * 1.2);
  expect(b.height / b.width).toBeCloseTo(a.height / a.width, 2);
  const slot = await page.locator(scene).evaluate((el) => el.parentElement!.getBoundingClientRect().toJSON());
  expect(slot.width).toBeCloseTo(b.width, 0);
  // The same spot on the same scene is still under the pointer.
  expect(Math.abs(b.y + b.height * 0.75 - at.y)).toBeLessThan(1.5);
  // Section names keep their size; the scratch area and the page don't zoom.
  expect((await box(page, '[data-divider-id="d4"] .divider-label')).height).toBeCloseTo(section.height, 0);
  await expect(page.locator(".scratch .zoom-controls .pct")).toHaveText("100%");
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);

  // The wheel alone still scrolls it.
  const timeline = page.locator(".pane.timeline");
  const top = await timeline.evaluate((el) => el.scrollTop);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => timeline.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
});

test("the timeline's zoom buttons step and reset; Fit and Ctrl+0 show the whole story", async ({ app: page }) => {
  const pct = page.locator(".cards-toolbar .zoom-controls .pct");
  const slot = page.locator(".timeline .slot").first();
  await page.getByRole("button", { name: "Zoom the timeline in" }).click();
  await expect(pct).toHaveText("125%");
  expect((await slot.boundingBox())!.width).toBeCloseTo(176 * 1.25, 0);
  await page.getByRole("button", { name: "Zoom the timeline out" }).click();
  await page.getByRole("button", { name: "Zoom the timeline out" }).click();
  await expect(pct).toHaveText("80%");
  await pct.click();
  await expect(pct).toHaveText("100%");
  expect((await slot.boundingBox())!.width).toBeCloseTo(176, 0);

  const timeline = page.locator(".pane.timeline");
  const scrolls = () => timeline.evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(await scrolls()).toBe(true);
  await page.getByRole("toolbar", { name: "Timeline zoom" }).getByRole("button", { name: "Fit" }).click();
  expect(await scrolls()).toBe(false);
  const fitted = (await pct.textContent())!;
  expect(parseInt(fitted)).toBeLessThan(100);
  const pane = await box(page, ".pane.timeline");
  const bottoms = await page.locator(".timeline .card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
  expect(bottoms).toHaveLength(12);
  for (const bottom of bottoms) expect(bottom).toBeLessThanOrEqual(pane.y + pane.height);

  // Just small enough: any bigger and it scrolls again. Zooming from the top
  // keeps the top where it is, the buttons included, so they can be pressed again...
  const scrollTop = () => timeline.evaluate((el) => el.scrollTop);
  await page.getByRole("button", { name: "Zoom the timeline in" }).click();
  expect(await scrolls()).toBe(true);
  expect(await scrollTop()).toBe(0);
  // ...and so does Ctrl+wheel over the header, above every scene.
  const head = await box(page, ".timeline .pane-label");
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2);
  const zoomed = (await pct.textContent())!;
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(pct).not.toHaveText(zoomed);
  expect(await scrollTop()).toBe(0);
  // Ctrl+0 with the pointer over the timeline fits it too, leaving the scratch area be.
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10);
  await page.keyboard.press("Control+0");
  await expect(pct).toHaveText(fitted);
  expect(await scrolls()).toBe(false);
  await expect(page.locator(".scratch .zoom-controls .pct")).toHaveText("100%");
});

test("a long Ctrl+wheel pinch keeps the same spot under the pointer all the way", async ({ app: page }) => {
  const scene = '.timeline [data-card-id="c7"]';
  const a = await box(page, scene);
  const at = { x: a.x + a.width * 0.3, y: a.y + a.height * 0.6 };
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  // Many small steps, each scrolling in whole pixels: without care, the spot creeps (5px by the end here).
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -3);
  await page.keyboard.up("Control");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).not.toHaveText("100%");
  const b = await box(page, scene);
  expect(b.width).toBeGreaterThan(a.width * 1.15);
  expect(Math.abs(b.y + b.height * 0.6 - at.y)).toBeLessThan(1);
});

test("zoomed in past the timeline's width, Ctrl+wheel keeps the spot under the pointer sideways too", async ({ app: page }) => {
  await page.setViewportSize({ width: 250, height: 900 });
  const timeline = page.locator(".pane.timeline");
  await page.mouse.move(125, 300);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -400); // as far as 200%
  await page.keyboard.up("Control");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).toHaveText("200%");
  expect(await timeline.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(100);

  const scene = '.timeline [data-card-id="c1"]';
  await page.locator(scene).scrollIntoViewIfNeeded();
  await timeline.evaluate((el) => (el.scrollLeft = 100));
  const a = await box(page, scene);
  const at = { x: a.x + a.width * 0.8, y: a.y + a.height * 0.5 };
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 20);
  await page.keyboard.up("Control");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).not.toHaveText("200%");
  const b = await box(page, scene);
  expect(Math.abs(b.x + b.width * 0.8 - at.x)).toBeLessThan(1);
  expect(Math.abs(b.y + b.height * 0.5 - at.y)).toBeLessThan(1);
});

test("Ctrl+wheel while drawing a box in the timeline doesn't zoom it", async ({ app: page }) => {
  const pct = page.locator(".cards-toolbar .zoom-controls .pct");
  const spot = await timelineEndSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x - 60, spot.y - 40, { steps: 3 });
  await expect(page.locator(".marquee")).toHaveCount(1);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await page.mouse.up();
  await expect(pct).toHaveText("100%");
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
});

test("a selected scene's ring stays as thick on screen at any timeline zoom", async ({ app: page }) => {
  await page.getByRole("button", { name: "Zoom the timeline out" }).click();
  await page.getByRole("button", { name: "Zoom the timeline out" }).click();
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).toHaveText("64%");
  await page.locator('.timeline [data-card-id="c2"]').click();
  const ring = await page.locator('.timeline [data-card-id="c2"]').evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth));
  // (Outlines are drawn in whole pixels: 2px / 0.64 comes out at 3.)
  expect(ring * 0.64).toBeGreaterThan(1.75);
  expect(ring * 0.64).toBeLessThan(2.25);
});

test("a selected scratch card's ring stays as thick on screen too, at any zoom of the scratch area", async ({ app: page }) => {
  const zoomOut = page.getByRole("button", { name: "Zoom out", exact: true });
  for (let i = 0; i < 4; i++) await zoomOut.click();
  await expect(page.locator(".scratch .zoom-controls .pct")).toHaveText("41%");
  await page.locator('[data-card-id="s1"]').click();
  const ring = await page.locator('[data-card-id="s1"]').evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth));
  expect(ring * 0.41).toBeGreaterThan(1.75);
  expect(ring * 0.41).toBeLessThan(2.25);
});

test("Fit doesn't count a card grown while it's edited, and leaves a timeline with no scenes at 100%", async ({ app: page }) => {
  const pct = page.locator(".cards-toolbar .zoom-controls .pct");
  const fit = page.getByRole("toolbar", { name: "Timeline zoom" }).getByRole("button", { name: "Fit" });
  await fit.click();
  const fitted = (await pct.textContent())!;
  await pct.click();

  // Typing more into the last scene grows it past the bottom row; Ctrl+0 fits the rows as they are.
  await page.locator('.timeline [data-card-id="c12"]').dblclick();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" And then, line after line, everything else that happens on the long drive home.".repeat(3));
  const pane = await box(page, ".pane.timeline");
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10);
  await page.keyboard.press("Control+0");
  await expect(pct).toHaveText(fitted);
  await expect(page.locator(".card.editing")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // With only sections left, a timeline too short for them has no cards to shrink.
  await page.mouse.move(pane.x + pane.width / 2, pane.y + 40);
  await page.keyboard.press("Control+a");
  for (const label of await page.locator(".divider-label").all()) await label.click({ modifiers: ["Shift"] });
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline .slot")).toHaveCount(0);
  await expect(page.locator(".divider")).toHaveCount(3);
  await page.setViewportSize({ width: 1100, height: 520 });
  const bar = await box(page, ".splitbar");
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, 0, { steps: 4 });
  await page.mouse.up();
  const timeline = page.locator(".pane.timeline");
  expect(await timeline.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await fit.click();
  await expect(pct).toHaveText("100%");
});

servedTest("a new, empty board says how to begin", async ({ served: page }) => {
  await expect(page).toHaveTitle("Scenery");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("tab", { name: "Cards" }).click();
  await expect(page.locator(".flow-empty")).toContainText("Double-click to add a scene");
  await expect(page.locator(".scratch-empty")).toContainText("Double-click to add an idea");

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
  await expect(page.locator(".timeline .card .text")).toHaveText(["INT. BANK - DAY"]);
});

servedTest("the places drawn where the first cards go aren't in the way: a double-click on one adds a card right there", async ({ served: page }) => {
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("tab", { name: "Cards" }).click();
  await expect(page.locator(".flow-empty .place")).toHaveCount(7);
  const place = (await page.locator(".scratch-empty .place").nth(2).boundingBox())!;
  const spot = { x: place.x + place.width / 2, y: place.y + place.height / 2 };
  await page.mouse.move(spot.x, spot.y);
  // Nothing there to press, by the look of the pointer or to the keyboard.
  expect(await page.evaluate((p) => getComputedStyle(document.elementFromPoint(p.x, p.y)!).cursor, spot)).toBe("default");
  await expect(page.locator(".flow-empty button, .scratch-empty button")).toHaveCount(0);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.locator(".scratch-empty")).toHaveCount(0);
  const added = await box(page, ".card.editing");
  expect(Math.abs(added.x - place.x)).toBeLessThan(1.5);
  expect(Math.abs(added.y - place.y)).toBeLessThan(1.5);
  expect([added.width, added.height]).toEqual([place.width, place.height]);
});

test("? opens the mouse and keyboard sheet; Esc closes it", async ({ app: page }) => {
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Mouse and keyboard" });
  await expect(help).toBeVisible();
  await expect(help).toContainText("Middle-drag");
  await expect(help).toContainText("Ctrl+A");
  // The board's keys are off while it's open.
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
  await expect(page.locator(".timeline .card")).toHaveCount(12);

  await page.getByRole("button", { name: "Mouse and keyboard: help" }).click();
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

base("an unexpected error shows a message instead of failing silently", async ({ page }) => {
  await loadSample(page);
  await page.evaluate(() => setTimeout(() => { throw new Error("test failure"); }));
  await expect(page.locator(".banner")).toContainText("Something went wrong in Scenery (test failure)");
  await page.evaluate(() => {
    void Promise.reject(new Error("async failure"));
  });
  await expect(page.locator(".banner")).toContainText("async failure");
});
