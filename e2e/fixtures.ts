import { test as base, expect, type Locator, type Page } from "@playwright/test";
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

/** A double click on `what`, as a hurried person makes one: the second press is a moment later (once `between` is done), on whatever's there by then. */
export async function twice(page: Page, what: Locator, between?: () => Promise<unknown>) {
  const b = (await what.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (const clickCount of [1, 2]) {
    if (clickCount === 2) await between?.();
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
  }
}

/** Something's asked before it's done: check what, and press the button named. */
export async function answer(page: Page, question: string, detail: string, button: string) {
  const asked = page.getByRole("alertdialog", { name: question, exact: true });
  await expect(asked).toHaveAccessibleDescription(detail);
  await asked.getByRole("button", { name: button, exact: true }).click();
  await expect(asked).toHaveCount(0);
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

/** The first line of each timeline card's text (a scene's slugline, in the sample). */
export const firstLines = (page: Page) =>
  page.locator(".timeline .card").evaluateAll((els) => els.map((e) => (e.querySelector(".text")?.textContent ?? "").split("\n")[0]));

/**
 * Cards whose first line doesn't show in full (cut off by the card, or by
 * the "…" after its last line).
 */
export const cutFirstLines = (page: Page) =>
  page.locator(".card .text").evaluateAll((els) =>
    els
      .filter((e) => {
        const text = e.firstChild as Text;
        const end = text.data.indexOf("\n");
        const line = document.createRange();
        line.setStart(text, 0);
        line.setEnd(text, end < 0 ? text.length : end);
        const r = line.getBoundingClientRect();
        const box = e.getBoundingClientRect();
        return r.bottom > box.bottom + 1 || r.right > box.right + 1 || e.scrollWidth > e.clientWidth + 1;
      })
      .map((e) => e.textContent),
  );

/** Double-click the end of the timeline and type a new scene's text. */
export async function addSceneAtEnd(page: Page, text: string) {
  const spot = await timelineEndSpot(page);
  await page.mouse.dblclick(spot.x, spot.y);
  await page.keyboard.type(text);
  await page.keyboard.press("Escape");
}
