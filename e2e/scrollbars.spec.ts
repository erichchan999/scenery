import { test, expect, box } from "./fixtures";
import { needsChrome } from "./fakeFiles";

// Headless Chrome hides scrollbars; Chrome on Windows draws real ones. Showing
// them is a launch option, which applies to the whole file, so this test has
// a file of its own.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("pressing on the timeline's scrollbar scrolls instead of drawing a box", async ({ app: page }) => {
  needsChrome(page, "draw scrollbars without a window");
  const timeline = page.locator(".pane.timeline");
  const bar = await timeline.evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth);
  expect(bar).toBeGreaterThan(0);
  const pane = await box(page, ".pane.timeline");
  // Chrome now and then doesn't take up a press on a scrollbar as soon as the page is there: let it draw it first.
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
  });
  await page.mouse.move(pane.x + pane.width - bar / 2, pane.y + 40);
  await page.mouse.down();
  await page.mouse.move(pane.x + pane.width - bar / 2, pane.y + 140, { steps: 5 });
  await expect(page.locator(".marquee")).toHaveCount(0);
  await page.mouse.up();
  expect(await timeline.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
