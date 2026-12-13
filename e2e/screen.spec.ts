import type { Page } from "@playwright/test";
import { test as base } from "@playwright/test";
import { test, expect, box } from "./fixtures";
import { test as servedTest, loadSample } from "./fakeFiles";

/** A spot in the scratch area with no card under it (top right). */
async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 160, y: vp.y + 70 };
}

test("timeline shows numbered scenes under act dividers", async ({ app: page }) => {
  await expect(page.locator(".timeline .card .num")).toHaveText(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  await expect(page.locator(".act-label")).toHaveText(["Act I", "Act II", "Act III"]);
  // Just the names: no count, no hints, no undo buttons, one action button.
  await expect(page.locator(".timeline .pane-label")).toHaveText("Timeline");
  await expect(page.locator(".scratch .pane-label")).toHaveText("Scratch");
  await expect(page.locator(".timeline .pane-actions button")).toHaveText(["Add Section"]);
  await expect(page.getByRole("button", { name: /undo|redo/i })).toHaveCount(0);

  // Each divider starts its own row, above the first scene of its act.
  const act2 = await box(page, '[data-divider-id="d4"]');
  const scene5 = await box(page, '.timeline [data-card-id="c5"]');
  const scene4 = await box(page, '.timeline [data-card-id="c4"]');
  expect(act2.y).toBeGreaterThan(scene4.y + scene4.height - 1);
  expect(scene5.y).toBeGreaterThan(act2.y);
  expect(scene5.x).toBeLessThan(scene4.x);
});

test("sample sluglines show in full on every card", async ({ app: page }) => {
  const clipped = await page.locator(".card .heading").evaluateAll((els) =>
    els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  );
  expect(clipped).toEqual([]);
});

test("scratch area shows its loose cards", async ({ app: page }) => {
  await expect(page.locator(".scratch .card")).toHaveCount(5);
  await expect(page.locator(".scratch .card").first()).toContainText("Flashback?");
  // Each card sits at its own stored position (start camera: pan 24,44, 100%).
  const vp = await box(page, ".viewport");
  const stored: Record<string, [number, number]> = { s1: [40, 40], s2: [300, 70], s3: [580, 30], s4: [130, 240], s5: [430, 260] };
  for (const [id, [x, y]] of Object.entries(stored)) {
    const b = await box(page, `[data-card-id="${id}"]`);
    expect([b.x - vp.x, b.y - vp.y], id).toEqual([24 + x, 44 + y]);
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
  await page.locator('.timeline [data-card-id="c1"] .heading .text').dblclick();
  await expect(page.locator(".timeline textarea.heading")).toBeFocused();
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

test("wheel pans; Ctrl+wheel zooms around the cursor", async ({ app: page }) => {
  const card = '.scratch [data-card-id="s2"]';
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);

  const a = await box(page, card);
  await page.mouse.wheel(0, 100);
  await expect.poll(async () => (await box(page, card)).y).toBeCloseTo(a.y - 100, 0);

  const b = await box(page, card);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect(page.locator(".zoom-controls .pct")).not.toHaveText("100%");
  const c = await box(page, card);
  const k = c.width / b.width;
  expect(k).toBeGreaterThan(1);
  // The card moved away from the cursor in proportion: the cursor's spot stayed put.
  expect(c.x - spot.x).toBeCloseTo((b.x - spot.x) * k, 0);
  expect(c.y - spot.y).toBeCloseTo((b.y - spot.y) * k, 0);
  // The page itself didn't zoom.
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
});

test("Ctrl+0 and Fit bring every scratch card into view", async ({ app: page }) => {
  const spot = await emptyScratchSpot(page);
  await middleDrag(page, spot, -1100, -600, 4);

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

  await middleDrag(page, spot, 900, 0, 3);
  await page.getByRole("button", { name: "Fit" }).click();
  expect(await allInside()).toBe(true);
});

test("zoom buttons step and reset", async ({ app: page }) => {
  const pct = page.locator(".zoom-controls .pct");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(pct).toHaveText("125%");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(pct).toHaveText("80%");
  await pct.click();
  await expect(pct).toHaveText("100%");
});

servedTest("a new, empty board says how to begin", async ({ served: page }) => {
  await expect(page).toHaveTitle("Scenery");
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.locator(".flow-empty")).toContainText("Double-click here to add a scene");
  await expect(page.locator(".scratch-empty")).toContainText("Double-click anywhere here");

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

base("an unexpected error shows a message instead of failing silently", async ({ page }) => {
  await loadSample(page);
  await page.evaluate(() => setTimeout(() => { throw new Error("test failure"); }));
  await expect(page.locator(".banner")).toContainText("Something went wrong in Scenery (test failure)");
  await page.evaluate(() => {
    void Promise.reject(new Error("async failure"));
  });
  await expect(page.locator(".banner")).toContainText("async failure");
});
