import { test as base, expect, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { loadSample } from "./fakeFiles";

// The built app, opened straight from disk.
export const APP = pathToFileURL(resolve("dist/index.html")).href;

/** `app`: the built app with the sample board open from a (stand-in) file. Fails the test on any page error. */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await loadSample(page);
    await use(page);
    expect(errors, "no errors in the page").toEqual([]);
  },
});

export { expect };

export async function box(page: Page, selector: string) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`${selector} is not visible`);
  return b;
}

/** An empty spot in the timeline where a double-click adds a scene at the end. */
export async function timelineEndSpot(page: Page) {
  const last = page.locator(".timeline .slot").last();
  if ((await last.count()) === 0) {
    const pane = await box(page, ".pane.timeline");
    return { x: pane.x + pane.width / 2, y: pane.y + pane.height / 2 };
  }
  await last.scrollIntoViewIfNeeded();
  const b = (await last.boundingBox())!;
  return { x: b.x + b.width + 80, y: b.y + b.height / 2 };
}

/** Double-click the end of the timeline and type a new scene's heading. */
export async function addSceneAtEnd(page: Page, heading: string) {
  const spot = await timelineEndSpot(page);
  await page.mouse.dblclick(spot.x, spot.y);
  await page.keyboard.type(heading);
  await page.keyboard.press("Escape");
}
