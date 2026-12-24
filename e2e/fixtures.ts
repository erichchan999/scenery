import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { errorsIn, loadSample } from "./fakeFiles";
import { serialize } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

// The built app, opened straight from disk.
export const APP = pathToFileURL(resolve("dist/index.html")).href;

/** `app`: the built app with the sample board open from a (stand-in) file. Fails the test on any page error. */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors = errorsIn(page);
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

// ---------- The start screen, and the top bar ----------

/** The projects kept in this browser; the first is the last one opened. */
export const boardList = (page: Page) => page.getByRole("region", { name: "Your projects" });
export const boardNames = (page: Page) => boardList(page).locator(".start-board-name");
export const reopenButton = (page: Page) => boardList(page).getByRole("button", { name: /^Last opened/ });

/** Where the open project's saved: its file's name, if it has one. */
export const status = (page: Page) => page.locator(".file-status");
export const autoSave = (page: Page) => page.getByRole("switch", { name: "Auto save" });

/** What a file of the sample board says, under any title, left looking somewhere of its own. */
export const fare = (title = "The Last Fare") =>
  serialize({ ...sampleBoard(), title }, { split: 0.5, pan: { x: 30, y: 50 }, zoom: 0.8, timelineZoom: 0.6, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" });

// ---------- The Script tab ----------

/** The script, to write in; and one of its lines. */
export const editor = (page: Page) => page.locator(".script-text");
export const line = (page: Page, i: number) => editor(page).locator(".ln").nth(i);

/** Each line's element, and its text as typed, in a script drawn on the page. */
export const linesIn = (where: Locator) => where.locator(".ln").evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.type, e.textContent ?? ""]));
export const lines = (page: Page) => linesIn(editor(page));

/** Go to the Script tab: the keyboard's in the script. */
export async function openScript(page: Page) {
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(editor(page)).toBeFocused();
}

// ---------- The Cards tab ----------

export const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);

/** Bottom right of the scratch area: empty in the sample board. */
export async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 300, y: vp.y + vp.height - 130 };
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
        return r.bottom > box.bottom + 1 || r.right > box.right + 1;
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
